#!/usr/bin/env python3
"""Restore a backup_export.py backup into an empty Postgres and check it.

Used two ways:
  * monthly restore drill in Actions (.github/workflows/restore-test.yml):
    newest R2 backup -> throwaway postgres:17 -> counts, links, signals
  * a real restore (see docs/backups.md)

    python backup_restore.py --dir restore/ --db postgresql://postgres:pw@localhost:5432/postgres --init --refresh

Steps: verify every file's sha256 against manifest.json; (--init) create the
Supabase roles and apply the schema files; load each table in manifest order
with triggers and foreign-key checks off (jobs <-> job_versions reference each
other); reset identity sequences; then verify row counts and every link the
foreign keys would have checked. --refresh also rebuilds the derived data
(fill_job_text_flags, refresh_signals) and checks the site functions work.
Needs the `psql` client on PATH; stdlib only otherwise.
"""

from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import re
import subprocess
import sys
import time
from pathlib import Path
from typing import Iterator

HERE = Path(__file__).resolve().parent
SCHEMA_FILES = ["schema.sql", "schema_phase2.sql", "schema_phase3.sql", "schema_web.sql"]
ROLES_SQL = """
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
  alter role service_role bypassrls;
end $$;
"""
# Links the foreign keys guarantee; checked after loading with checks off.
# Each query must return 0.
LINK_CHECKS = {
    "jobs without company": "select count(*) from public.jobs j where not exists (select 1 from public.companies c where c.id = j.company_id)",
    "versions without job": "select count(*) from public.job_versions v where not exists (select 1 from public.jobs j where j.id = v.job_id)",
    "jobs whose current version is missing": "select count(*) from public.jobs j where j.current_version_id is not null and not exists (select 1 from public.job_versions v where v.id = j.current_version_id)",
    "jobs without any version": "select count(*) from public.jobs j where not exists (select 1 from public.job_versions v where v.job_id = j.id)",
    "events without company": "select count(*) from public.scrape_events e where not exists (select 1 from public.companies c where c.id = e.company_id)",
    "enrichments for unknown content": "select count(*) from public.job_enrichments e where not exists (select 1 from public.job_versions v where v.content_hash = e.content_hash)",
}
# COPY in CSV mode with quote/delimiter bytes that JSON text can never contain
# raw (json.dumps escapes all control characters), so each line loads verbatim.
COPY_OPTS = "format csv, quote e'\\x01', delimiter e'\\x02'"
TABLE_RE = re.compile(r"^[a-z_]+$")


class RestoreError(Exception):
    pass


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def read_manifest(folder: Path) -> dict:
    path = folder / "manifest.json"
    if not path.is_file():
        raise RestoreError(f"{path} not found")
    m = json.loads(path.read_text())
    if not m.get("tables"):
        raise RestoreError("manifest lists no tables")
    for table in m["tables"]:
        if not TABLE_RE.match(table):
            raise RestoreError(f"unexpected table name in manifest: {table!r}")
    return m


def verify_files(folder: Path, manifest: dict) -> None:
    for table, info in manifest["tables"].items():
        path = folder / f"{table}.ndjson.gz"
        if not path.is_file():
            raise RestoreError(f"{path.name} missing")
        if sha256(path) != info["sha256"]:
            raise RestoreError(f"{path.name}: sha256 does not match manifest")


def copy_lines(path: Path) -> Iterator[str]:
    """NDJSON rows as COPY data lines; rejects anything that is not one JSON object per line."""
    with gzip.open(path, "rt", encoding="utf-8") as f:
        for n, line in enumerate(f, 1):
            line = line.rstrip("\n")
            if not line:
                continue
            if "\x01" in line or "\x02" in line or not line.startswith("{"):
                raise RestoreError(f"{path.name} line {n}: not a JSON object line")
            yield line


def load_script(table: str) -> tuple[str, str]:
    """SQL before and after the COPY data for one table (one psql session)."""
    before = (
        "\\set ON_ERROR_STOP on\n"
        "set session_replication_role = replica;\n"  # no triggers, no FK checks
        "create temp table raw (line jsonb);\n"
        f"copy raw (line) from stdin with ({COPY_OPTS});\n"
    )
    after = (
        "\\.\n"
        f"insert into public.{table} overriding system value\n"
        f"  select (jsonb_populate_record(null::public.{table}, line)).* from raw;\n"
        f"select setval(pg_get_serial_sequence('public.{table}', 'id'),"
        f" greatest((select max(id) from public.{table}), 1));\n"
    )
    return before, after


def psql(db: str, sql: str | None = None, file: Path | None = None) -> str:
    cmd = ["psql", db, "-X", "-q", "-At", "-v", "ON_ERROR_STOP=1"]
    cmd += ["-f", str(file)] if file else ["-c", sql or ""]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        raise RestoreError(f"psql failed: {r.stderr.strip()[-2000:]}")
    return r.stdout.strip()


def load_table(db: str, folder: Path, table: str) -> None:
    before, after = load_script(table)
    proc = subprocess.Popen(["psql", db, "-X", "-q", "-v", "ON_ERROR_STOP=1"], stdin=subprocess.PIPE,
                            stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8")
    assert proc.stdin is not None
    try:
        proc.stdin.write(before)
        for line in copy_lines(folder / f"{table}.ndjson.gz"):
            proc.stdin.write(line)
            proc.stdin.write("\n")
        proc.stdin.write(after)
    except BrokenPipeError:
        pass  # psql stopped early; its stderr says why
    _, err = proc.communicate()  # flushes and closes stdin
    if proc.returncode != 0:
        raise RestoreError(f"loading {table} failed: {err.strip()[-2000:]}")


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--dir", type=Path, required=True, help="folder with manifest.json and <table>.ndjson.gz")
    p.add_argument("--db", required=True, help="postgres connection URL of an EMPTY database")
    p.add_argument("--init", action="store_true", help="create Supabase roles and apply the schema files first")
    p.add_argument("--refresh", action="store_true", help="rebuild derived data and check the site functions")
    args = p.parse_args(argv)
    t0 = time.monotonic()
    try:
        manifest = read_manifest(args.dir)
        verify_files(args.dir, manifest)
        print(f"backup {manifest.get('created_at')}: {len(manifest['tables'])} files, sha256 ok", flush=True)
        if args.init:
            psql(args.db, ROLES_SQL)
            for f in SCHEMA_FILES:
                psql(args.db, file=HERE / f)
            print(f"schema applied ({', '.join(SCHEMA_FILES)})", flush=True)
        for table in manifest["tables"]:
            if int(psql(args.db, f"select count(*) from public.{table}")) != 0:
                raise RestoreError(f"public.{table} is not empty; restore into an empty database")
        problems: list[str] = []
        for table, info in manifest["tables"].items():
            t = time.monotonic()
            load_table(args.db, args.dir, table)
            got = int(psql(args.db, f"select count(*) from public.{table}"))
            ok = got == info["rows"]
            print(f"  {table:18} {got:>9,} rows {'ok' if ok else 'EXPECTED ' + format(info['rows'], ',')}"
                  f"  {time.monotonic() - t:5.1f}s", flush=True)
            if not ok:
                problems.append(f"{table}: {got} rows, manifest says {info['rows']}")
        # Fresh tables have no planner statistics; without them refresh_signals()
        # took 203s instead of ~3s on 60k jobs.
        psql(args.db, "analyze")
        for name, sql in LINK_CHECKS.items():
            n = int(psql(args.db, sql))
            print(f"  check {name}: {n}")
            if n:
                problems.append(f"{n} {name}")
        if args.refresh:
            print("  fill_job_text_flags:", psql(args.db, "select public.fill_job_text_flags()"), flush=True)
            print("  refresh_signals:", psql(args.db, "select public.refresh_signals()"), flush=True)
            psql(args.db, "analyze")
            jobs = int(psql(args.db, "select count(*) from public.jobs"))
            sig = int(psql(args.db, "select count(*) from public.job_signals_daily"))
            web = int(psql(args.db, "select count(*) from web.companies()"))
            print(f"  job_signals_daily {sig:,} rows (jobs {jobs:,}); web.companies() {web:,}")
            if sig != jobs:
                problems.append(f"job_signals_daily has {sig} rows, jobs has {jobs}")
            if web == 0:
                problems.append("web.companies() returned nothing")
    except RestoreError as exc:
        print(f"RESTORE FAILED: {exc}", file=sys.stderr)
        return 1
    if problems:
        print("RESTORE CHECKS FAILED:\n  " + "\n  ".join(problems), file=sys.stderr)
        return 1
    print(f"restore ok in {time.monotonic() - t0:.0f}s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
