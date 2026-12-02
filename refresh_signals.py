"""Daily signals refresh, one API request per step.

`select refresh_signals()` does every step in one call, and Supabase's API
gateway cuts a request at ~125 s (HTTP 504; the database keeps running the
function and commits it). One call reached 114.5 s on 2026-12-01 with no new
work, so the daily job calls the steps separately, chunked where the function
takes a limit. Each step has its own 125 s, and the database's own limit per
function is 300 s.

    python refresh_signals.py          # what Actions runs after the scrape + enrich

On a 504 or a client timeout the step is still running in the database: wait
until it has surely ended (its 300 s statement timeout), then call it again; the
second call only does what is left. A step slower than WARN_SECONDS prints a
GitHub warning, so slowdowns show up before they break anything.

refresh_signals_core recomputes only companies whose inputs changed (marked by
triggers, see schema_phase3.sql), at most p_seconds per call, and is called
again while companies_left > 0. Re-applying schema_phase3.sql marks every
company once (a full recompute spread over a few calls).

Exit codes: 0 ok, 1 a step failed (or kept timing out), 2 missing config.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from collections.abc import Callable
from typing import Any

import httpx

import local_env

WARN_SECONDS = 90          # gateway cuts at ~125 s
CLIENT_TIMEOUT = 330       # longer than the 300 s statement timeout
WAIT_AFTER_CUTOFF = 180    # 300 s DB limit minus the ~125 s already spent
TRIES = 3

# (rpc name, request body, chunk size or None). A chunked step is called again
# while a call returns a full chunk.
STEPS: list[tuple[str, dict[str, Any], int | None]] = [
    ("fill_job_text_flags", {"p_limit": 5000}, 5000),   # 17.5k took 119 s (wave 2)
    ("fill_enrichment_facts", {}, 15000),          # its skills backfill takes 15k per call
    ("fill_job_version_changes", {"p_limit": 500}, 500),   # ~64 ms per row on Supabase Micro
    ("refresh_signals_core", {"p_seconds": 60}, None),   # called again while companies_left > 0
    ("refresh_skill_demand", {}, None),
]
MAX_CHUNKS = 30


CORE_SUM_KEYS = ("companies_done", "rows_deleted", "rows_inserted")


class StepFailed(Exception):
    pass


def warn(msg: str) -> None:
    print(f"::warning::{msg}" if os.environ.get("GITHUB_ACTIONS") else f"WARNING: {msg}", flush=True)


def call_step(db: httpx.Client, name: str, body: dict[str, Any],
              sleep: Callable[[float], None] = time.sleep) -> tuple[Any, float]:
    """One RPC call with the 504 rule above. Returns (result, seconds of the last try)."""
    for attempt in range(1, TRIES + 1):
        t0 = time.monotonic()
        try:
            r = db.post(f"/rpc/{name}", json=body)
        except httpx.TimeoutException:
            status, text = None, "client timeout"
        else:
            status, text = r.status_code, r.text
        secs = time.monotonic() - t0
        if status == 200:
            return r.json(), secs
        if status in (None, 502, 503, 504):
            warn(f"{name}: {text[:80] if status is None else f'HTTP {status}'} after {secs:.0f} s "
                 f"(try {attempt}/{TRIES}); the database may still be running it")
            if attempt < TRIES:
                sleep(WAIT_AFTER_CUTOFF)
            continue
        raise StepFailed(f"{name}: HTTP {status}: {text[:300]}")
    raise StepFailed(f"{name}: no answer after {TRIES} tries")


def missing_function(err: StepFailed) -> bool:
    # PostgREST: function not found in the schema cache (SQL not applied yet).
    return "PGRST202" in str(err)


def run(db: httpx.Client, sleep: Callable[[float], None] = time.sleep) -> list[dict[str, Any]]:
    report: list[dict[str, Any]] = []
    for name, body, chunk in STEPS:
        total, calls, secs_total, slowest, result = 0, 0, 0.0, 0.0, None
        core: dict[str, Any] = {}
        while True:
            try:
                result, secs = call_step(db, name, body, sleep)
            except StepFailed as e:
                if name == "refresh_signals_core" and missing_function(e) and body:
                    # schema_phase3.sql from before 2026-12-02: full rebuild, no arguments.
                    warn("refresh_signals_core(p_seconds) missing; calling the old full refresh "
                         "(apply schema_phase3.sql)")
                    body = {}
                    continue
                if name == "refresh_signals_core" and missing_function(e):
                    # schema_phase3.sql from before 2026-12-01: only the all-in-one call exists.
                    warn("refresh_signals_core() missing; calling refresh_signals() (apply schema_phase3.sql)")
                    result, secs = call_step(db, "refresh_signals", {}, sleep)
                    report.append({"step": "refresh_signals (fallback)", "calls": 1,
                                   "seconds": round(secs, 1), "result": result})
                    return report
                raise
            calls += 1
            secs_total += secs
            slowest = max(slowest, secs)
            if secs > WARN_SECONDS:
                warn(f"{name} took {secs:.0f} s (API gateway limit ~125 s): time to make it smaller")
            if name == "refresh_signals_core" and isinstance(result, dict) and "companies_left" in result:
                # Incremental: companies whose inputs changed, p_seconds per call.
                for k in CORE_SUM_KEYS:
                    core[k] = core.get(k, 0) + (result.get(k) or 0)
                core["companies_left"] = result["companies_left"]
                if result.get("busy"):
                    warn("refresh_signals_core: another refresh is running; the rest waits "
                         "for the next refresh")
                    break
                if result["companies_left"] == 0:
                    break
                if calls >= MAX_CHUNKS:
                    warn(f"{name}: stopped after {calls} calls; the rest waits for the next refresh")
                    break
                continue
            n = result if isinstance(result, int) else None
            total += n or 0
            if chunk is None or n is None or n < chunk:
                break
            if calls >= MAX_CHUNKS:
                warn(f"{name}: stopped after {calls} chunks; the rest waits for the next refresh")
                break
        row = {"step": name, "calls": calls, "seconds": round(secs_total, 1),
               "slowest_call": round(slowest, 1),
               "result": total if chunk is not None else (core or result)}
        print(json.dumps(row), flush=True)
        report.append(row)
    return report


def summary_markdown(report: list[dict[str, Any]]) -> str:
    lines = ["### refresh_signals steps", "", "| step | calls | seconds | result |", "|---|---|---|---|"]
    for r in report:
        lines.append(f"| {r['step']} | {r['calls']} | {r['seconds']} | {json.dumps(r['result'])} |")
    lines.append(f"\nTotal: {sum(r['seconds'] for r in report):.1f} s")
    return "\n".join(lines) + "\n"


def main(argv: list[str] | None = None) -> int:
    argparse.ArgumentParser(description=__doc__.split("\n\n")[0]).parse_args(argv)
    local_env.load()
    url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    if not url or not key:
        print("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set", file=sys.stderr)
        return 2
    db = httpx.Client(base_url=f"{url}/rest/v1", timeout=CLIENT_TIMEOUT,
                      headers={"apikey": key, "Authorization": f"Bearer {key}"})
    try:
        report = run(db)
    except StepFailed as e:
        print(f"::error::{e}" if os.environ.get("GITHUB_ACTIONS") else f"ERROR: {e}", file=sys.stderr)
        return 1
    if path := os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(path, "a", encoding="utf-8") as f:
            f.write(summary_markdown(report))
    print(f"total {sum(r['seconds'] for r in report):.1f} s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
