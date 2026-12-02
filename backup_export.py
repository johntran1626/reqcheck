#!/usr/bin/env python3
"""Export the irreplaceable tables to compressed files for an off-site backup.

job_versions is append-only history that cannot be re-scraped, so a copy that
does not depend on Supabase's own 7-day backups is the cheapest insurance we
have. Reads go through PostgREST with the service key, paged by primary key,
so every request stays far below the API's 8s statement timeout.

    python backup_export.py --out backup/            # writes <table>.ndjson.gz + manifest.json

Each table becomes one gzip'd NDJSON file (one JSON row per line, all
columns). manifest.json records row counts, max ids and sha256 per file; the
export fails if a table's row count does not match what the API reports, so
a silently truncated backup never gets uploaded. Restore: load the NDJSON
into a fresh database created from the schema files (see docs/backups.md).
"""

from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

import httpx

import local_env

# Order matters only for restore convenience (parents first).
TABLES = [
    "companies",
    "scrape_runs",
    "jobs",
    "job_versions",
    "job_enrichments",
    "scrape_events",
    "waitlist_signups",
]
# Derivable, so not backed up: job_text_flags (recomputed by fill_job_text_flags()),
# signal views / materialized views (refresh_signals()).
PAGE_SIZE = 1000
MAX_ATTEMPTS = 4


def client() -> httpx.Client:
    url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    if not url or not key:
        sys.exit("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set")
    headers = {"apikey": key, "Accept": "application/json"}
    if not key.startswith("sb_"):
        headers["Authorization"] = f"Bearer {key}"
    return httpx.Client(base_url=f"{url}/rest/v1", headers=headers, timeout=120)


def get(db: httpx.Client, path: str, params: dict[str, str],
        headers: dict[str, str] | None = None) -> httpx.Response:
    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            r = db.get(path, params=params, headers=headers)
        except httpx.TransportError as exc:
            err = f"{type(exc).__name__}: {exc}"
        else:
            if r.status_code < 300:
                return r
            err = f"HTTP {r.status_code}: {r.text[:300]}"
            if r.status_code not in (408, 429, 500, 502, 503, 504):
                break
        if attempt < MAX_ATTEMPTS:
            time.sleep(2 ** attempt)
    raise RuntimeError(f"GET {path} failed: {err}")


def row_count(db: httpx.Client, table: str) -> int:
    r = get(db, f"/{table}", {"select": "id", "limit": "1"}, {"Prefer": "count=exact"})
    # Content-Range: 0-0/12345  (or */0 for an empty table)
    return int(r.headers["content-range"].rsplit("/", 1)[1])


def pages(db: httpx.Client, table: str, page_size: int = PAGE_SIZE) -> Iterator[list[dict[str, Any]]]:
    """Keyset pagination on the primary key: id > last, ordered, fixed page size."""
    last = 0
    while True:
        rows = get(db, f"/{table}", {"select": "*", "id": f"gt.{last}", "order": "id.asc",
                                     "limit": str(page_size)}).json()
        if not rows:
            return
        yield rows
        last = rows[-1]["id"]
        if len(rows) < page_size:
            return


def export_table(db: httpx.Client, table: str, out: Path, page_size: int = PAGE_SIZE) -> dict[str, Any]:
    expected = row_count(db, table)
    path = out / f"{table}.ndjson.gz"
    n, max_id = 0, 0
    with gzip.open(path, "wt", encoding="utf-8", compresslevel=6) as f:
        for rows in pages(db, table, page_size):
            for row in rows:
                f.write(json.dumps(row, ensure_ascii=False, separators=(",", ":")))
                f.write("\n")
            n += len(rows)
            max_id = rows[-1]["id"]
    # Rows only ever get added while we read (scraper/enricher may be running),
    # so more rows than counted is fine; fewer means a truncated export.
    if n < expected:
        raise RuntimeError(f"{table}: exported {n} rows but the API counted {expected}")
    return {"rows": n, "counted_before": expected, "max_id": max_id,
            "bytes": path.stat().st_size, "sha256": sha256(path)}


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def main(argv: list[str] | None = None) -> int:
    local_env.load()
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--out", type=Path, default=Path("backup"))
    p.add_argument("--tables", nargs="*", default=TABLES, help="subset of tables (default: all)")
    args = p.parse_args(argv)
    unknown = set(args.tables) - set(TABLES)
    if unknown:
        p.error(f"unknown tables: {sorted(unknown)}")

    args.out.mkdir(parents=True, exist_ok=True)
    started = time.monotonic()
    manifest: dict[str, Any] = {
        "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "git_sha": os.environ.get("GITHUB_SHA", ""),
        "format": "one gzip'd NDJSON file per table, all columns, ordered by id",
        "tables": {},
    }
    with client() as db:
        for table in args.tables:
            t0 = time.monotonic()
            info = export_table(db, table, args.out)
            manifest["tables"][table] = info
            print(f"{table:18} {info['rows']:>9,} rows  {info['bytes'] / 1e6:8.1f} MB  "
                  f"{time.monotonic() - t0:6.1f}s", flush=True)
    manifest["seconds"] = round(time.monotonic() - started, 1)
    (args.out / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    total = sum(t["bytes"] for t in manifest["tables"].values())
    print(f"total {total / 1e6:.1f} MB in {manifest['seconds']}s -> {args.out}/")
    return 0


if __name__ == "__main__":
    sys.exit(main())
