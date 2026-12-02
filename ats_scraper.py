#!/usr/bin/env python3
"""
Hiring Truth Engine — Phase 1 ATS ingestion.

Pulls every open posting from the public JSON job-board APIs of Greenhouse,
Lever and Ashby, normalizes it, hashes it, and hands it to Supabase where the
CDC functions in schema.sql decide whether to write a new job_versions row.

Environment:
    SUPABASE_URL                https://<project>.supabase.co
    SUPABASE_SERVICE_ROLE_KEY   service_role JWT or sb_secret_... key
    SCRAPE_TRIGGER              optional run label (default: "manual")
    GITHUB_SHA                  optional; recorded on the run when present

Usage:
    python ats_scraper.py                          # all active companies
    python ats_scraper.py --provider lever         # one ATS only
    python ats_scraper.py --company-id 42          # one company
    python ats_scraper.py --time-budget 3300       # stop cleanly before CI timeout
    python ats_scraper.py --board greenhouse:stripe --board ashby:ramp
                                                   # offline fetch test, no DB

Exit codes: 0 run finished (or stopped at time budget), 1 database unusable,
2 bad configuration / arguments, 130 interrupted.
"""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import logging
import os
import random
import re
import signal
import sys
import threading
import time
import unicodedata
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from typing import Any, Callable, Iterable, Iterator, Sequence, TypeVar
from urllib.parse import quote, urlsplit

import httpx

import local_env

log = logging.getLogger("ats_scraper")

# --------------------------------------------------------------------------- #
# Tunables
# --------------------------------------------------------------------------- #
USER_AGENT = "truereq-ingest/0.1"  # Ashby 403s Python's default urllib UA

COMPANY_BATCH_SIZE = 10            # log a progress line every N finished companies
DEFAULT_WORKERS = 8                # companies scraped in parallel
JOB_CHUNK_SIZE = 100               # jobs per ingest RPC (keeps request bodies ~<1MB)
MIN_JOB_CHUNK_SIZE = 10            # a chunk that hits the statement timeout is halved down to this

HTTP_TIMEOUT_S = 30.0
HTTP_CONNECT_TIMEOUT_S = 10.0
HTTP_MAX_ATTEMPTS = 5
HOST_MIN_INTERVAL_S = 0.25         # politeness floor between request starts to one host
HOST_MAX_INTERVAL_S = 10.0         # ceiling after adaptive slow-down on 429s
DEFAULT_RATE_LIMIT_WAIT_S = 60.0   # 429 without Retry-After
MAX_RETRY_AFTER_S = 300.0          # longer than this -> log, skip company, move on
BACKOFF_BASE_S = 2.0
BACKOFF_CAP_S = 60.0
RETRYABLE_HTTP = frozenset({408, 425, 500, 502, 503, 504})

DB_MAX_ATTEMPTS = 4
DB_TIMEOUT_S = 90.0
DB_FATAL_CONSECUTIVE_FAILURES = 3  # abort the run if Supabase is clearly down

# Bump ONLY with a deliberate migration plan: changing normalization or hashed
# fields makes every job look mutated on the next run.
HASH_SCHEMA_VERSION = 1

WORKPLACE_MAP = {
    "remote": "remote",
    "hybrid": "hybrid",
    "onsite": "onsite",
    "on-site": "onsite",
    "on site": "onsite",
    "in-office": "onsite",
    "inoffice": "onsite",
}


# --------------------------------------------------------------------------- #
# Errors
# --------------------------------------------------------------------------- #
class FetchError(Exception):
    """Upstream ATS failure. `status` matches the scrape status vocabulary in schema.sql."""

    def __init__(self, status: str, message: str, http_status: int | None = None):
        super().__init__(message)
        self.status = status
        self.http_status = http_status


class DatabaseError(Exception):
    pass


class StatementTimeout(DatabaseError):
    """Postgres canceled the call (SQLSTATE 57014, Supabase's API statement
    timeout). The RPC runs in one transaction, so nothing from it was kept."""


class BudgetExhausted(Exception):
    """Raised when continuing (or sleeping) would overrun the run's time budget."""


class ShutdownRequested(Exception):
    pass


# --------------------------------------------------------------------------- #
# Logging
# --------------------------------------------------------------------------- #
def _fmt_value(v: Any) -> str:
    s = str(v)
    return json.dumps(s) if (not s or any(c in s for c in ' ="\n')) else s


def kv(event: str, **fields: Any) -> str:
    return " ".join([event, *(f"{k}={_fmt_value(v)}" for k, v in fields.items() if v is not None)])


def setup_logging(verbose: bool) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s %(levelname)-7s %(message)s",
        datefmt="%Y-%m-%dT%H:%M:%S%z",
        stream=sys.stdout,
    )
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logging.getLogger("httpcore").setLevel(logging.WARNING)


# --------------------------------------------------------------------------- #
# Deadline-aware sleeping
# --------------------------------------------------------------------------- #
class Deadline:
    """Time budget shared by all workers. `stop()` wakes every sleeping worker so a
    budget cut, DB failure or Ctrl-C ends the run without waiting out backoffs."""

    def __init__(self, budget_s: float | None):
        self._end = None if budget_s is None else time.monotonic() + budget_s
        self._stop = threading.Event()

    def remaining(self) -> float:
        return float("inf") if self._end is None else self._end - time.monotonic()

    def stop(self) -> None:
        self._stop.set()

    def check(self) -> None:
        if self._stop.is_set():
            raise ShutdownRequested("run stopping")
        if self.remaining() <= 0:
            raise BudgetExhausted("time budget exhausted")

    def sleep(self, seconds: float) -> None:
        if seconds <= 0:
            self.check()
            return
        if seconds > self.remaining():
            raise BudgetExhausted(f"need to wait {seconds:.0f}s, only {max(0, self.remaining()):.0f}s left")
        if self._stop.wait(seconds):
            raise ShutdownRequested("run stopping")


def backoff_delay(attempt: int) -> float:
    """Exponential backoff with equal jitter: attempt 1 -> 1-2s, 2 -> 2-4s, ... capped."""
    ceiling = min(BACKOFF_CAP_S, BACKOFF_BASE_S * (2 ** (attempt - 1)))
    return ceiling / 2 + random.uniform(0, ceiling / 2)


def is_statement_timeout(status_code: int, body: str) -> bool:
    """PostgREST reports Postgres' 'canceling statement due to statement timeout' as HTTP 500 + code 57014."""
    return status_code == 500 and '"57014"' in body


def parse_retry_after(value: str | None) -> float | None:
    """Retry-After is either delta-seconds or an HTTP-date (RFC 9110 §10.2.3)."""
    if not value:
        return None
    value = value.strip()
    if value.isdigit():
        return float(value)
    try:
        when = parsedate_to_datetime(value)
    except (TypeError, ValueError, IndexError):
        return None
    if when.tzinfo is None:
        when = when.replace(tzinfo=timezone.utc)
    return max(0.0, (when - datetime.now(timezone.utc)).total_seconds())


# --------------------------------------------------------------------------- #
# Upstream HTTP client
# --------------------------------------------------------------------------- #
class AtsHttp:
    """GET-JSON client with per-host throttling, Retry-After handling and backoff.
    Thread-safe: workers share one connection pool and one schedule per host."""

    def __init__(self, deadline: Deadline, min_interval_s: float = HOST_MIN_INTERVAL_S):
        self._deadline = deadline
        self._min_interval = min_interval_s
        self._client = httpx.Client(
            timeout=httpx.Timeout(HTTP_TIMEOUT_S, connect=HTTP_CONNECT_TIMEOUT_S),
            headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
            follow_redirects=True,
        )
        self._lock = threading.Lock()
        self._next_slot: dict[str, float] = {}
        self._interval: dict[str, float] = {}

    def close(self) -> None:
        self._client.close()

    def _throttle(self, host: str) -> None:
        # Reserve the next free start slot for this host, then sleep outside the
        # lock. Request starts to one host stay >= interval apart across threads.
        with self._lock:
            now = time.monotonic()
            slot = max(now, self._next_slot.get(host, 0.0))
            self._next_slot[host] = slot + self._interval.get(host, self._min_interval)
        self._deadline.sleep(slot - now)

    def _slow_down(self, host: str) -> None:
        with self._lock:
            current = self._interval.get(host, self._min_interval)
            self._interval[host] = min(HOST_MAX_INTERVAL_S, max(current * 2, HOST_MIN_INTERVAL_S))

    def get_json(self, url: str, params: dict[str, str] | None = None) -> Any:
        host = urlsplit(url).hostname or url
        last_error: FetchError | None = None

        for attempt in range(1, HTTP_MAX_ATTEMPTS + 1):
            self._throttle(host)
            retry_wait: float | None = None
            try:
                resp = self._client.get(url, params=params)
            except httpx.TimeoutException as exc:
                last_error = FetchError("network_error", f"timeout: {type(exc).__name__}")
            except httpx.TransportError as exc:
                last_error = FetchError("network_error", f"{type(exc).__name__}: {exc}")
            else:
                code = resp.status_code
                if code == 200:
                    try:
                        return resp.json()
                    except ValueError as exc:
                        raise FetchError(
                            "parse_error", f"invalid JSON ({len(resp.content)} bytes): {exc}", code
                        ) from exc

                if code == 429:
                    header = parse_retry_after(resp.headers.get("Retry-After"))
                    wait = DEFAULT_RATE_LIMIT_WAIT_S if header is None else header
                    self._slow_down(host)
                    if wait > MAX_RETRY_AFTER_S:
                        raise FetchError("rate_limited", f"Retry-After {wait:.0f}s exceeds cap", code)
                    if attempt == HTTP_MAX_ATTEMPTS:
                        raise FetchError("rate_limited", f"still 429 after {attempt} attempts", code)
                    log.warning(kv("rate_limited", host=host, url=url, wait_s=round(wait, 1),
                                   retry_after_header=header is not None, attempt=attempt))
                    self._deadline.sleep(wait)
                    continue

                if code in (404, 410):
                    raise FetchError("not_found", f"HTTP {code}", code)
                if code in (401, 403):
                    raise FetchError("blocked", f"HTTP {code}", code)
                if code not in RETRYABLE_HTTP:
                    raise FetchError("http_error", f"HTTP {code}: {resp.text[:200]}", code)

                last_error = FetchError("http_error", f"HTTP {code}", code)
                header = parse_retry_after(resp.headers.get("Retry-After"))
                if header is not None and header <= MAX_RETRY_AFTER_S:
                    retry_wait = header

            if attempt < HTTP_MAX_ATTEMPTS:
                delay = retry_wait if retry_wait is not None else backoff_delay(attempt)
                log.warning(kv("http_retry", host=host, url=url, attempt=attempt,
                               error=str(last_error), wait_s=round(delay, 1)))
                self._deadline.sleep(delay)

        assert last_error is not None
        raise last_error


# --------------------------------------------------------------------------- #
# Text normalization
# --------------------------------------------------------------------------- #
_BLOCK_TAGS = frozenset({
    "address", "article", "aside", "blockquote", "br", "dd", "div", "dl", "dt", "figcaption",
    "figure", "footer", "h1", "h2", "h3", "h4", "h5", "h6", "header", "hr", "li", "ol", "p",
    "pre", "section", "table", "tbody", "td", "th", "thead", "tr", "ul",
})
_SKIP_TAGS = frozenset({"script", "style", "noscript", "template"})
_ZERO_WIDTH = dict.fromkeys(map(ord, "​‌‍⁠﻿­"), None)
_INLINE_WS = re.compile(r"[ \t\f\v\r]+")
_MANY_NEWLINES = re.compile(r"\n{3,}")
_ANY_WS = re.compile(r"\s+")
_BULLET_ALONE = re.compile(r"(?m)^-\n+(?=[^\n-])")
_BULLET_EMPTY = re.compile(r"(?m)^-$\n?")


class _TextExtractor(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self._skip_depth = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag in _SKIP_TAGS:
            self._skip_depth += 1
        elif tag == "li":
            self.parts.append("\n- ")
        elif tag in _BLOCK_TAGS:
            self.parts.append("\n")

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag in _BLOCK_TAGS:
            self.parts.append("\n")

    def handle_endtag(self, tag: str) -> None:
        if tag in _SKIP_TAGS:
            self._skip_depth = max(0, self._skip_depth - 1)
        elif tag in _BLOCK_TAGS:
            self.parts.append("\n")

    def handle_data(self, data: str) -> None:
        if not self._skip_depth:
            self.parts.append(data)


def normalize_text(text: str | None) -> str:
    """Canonical multi-line text: NFKC, no zero-width chars, trimmed lines, <=1 blank line."""
    if not text:
        return ""
    text = unicodedata.normalize("NFKC", text).translate(_ZERO_WIDTH)
    text = text.replace("\r\n", "\n")
    lines = (_INLINE_WS.sub(" ", line).strip() for line in text.split("\n"))
    text = "\n".join(lines)
    text = _BULLET_ALONE.sub("- ", text)        # <li><p>x</p></li> -> "- x"
    text = _BULLET_EMPTY.sub("", text)          # empty <li></li>
    return _MANY_NEWLINES.sub("\n\n", text).strip()


def html_to_text(fragment: str | None) -> str:
    if not fragment:
        return ""
    parser = _TextExtractor()
    parser.feed(fragment)
    parser.close()
    return normalize_text("".join(parser.parts))


def norm_field(value: Any) -> str | None:
    """Single-line field: NFKC, collapsed whitespace, empty -> None."""
    if value is None:
        return None
    text = unicodedata.normalize("NFKC", str(value)).translate(_ZERO_WIDTH)
    text = _ANY_WS.sub(" ", text).strip()
    return text or None


def norm_workplace(value: Any) -> str | None:
    key = norm_field(value)
    return WORKPLACE_MAP.get(key.lower()) if key else None


def join_unique(values: Iterable[Any], sep: str = "; ", sort: bool = True) -> str | None:
    seen: dict[str, None] = {}
    for v in values:
        n = norm_field(v)
        if n:
            seen.setdefault(n, None)
    items = sorted(seen, key=str.casefold) if sort else list(seen)
    return sep.join(items) or None


def to_utc_iso(value: Any) -> str | None:
    """ISO-8601 string or epoch milliseconds -> canonical UTC ISO-8601, else None."""
    if value is None or value == "":
        return None
    try:
        if isinstance(value, (int, float)) and not isinstance(value, bool):
            dt = datetime.fromtimestamp(value / 1000, tz=timezone.utc)
        else:
            dt = datetime.fromisoformat(str(value).strip().replace("Z", "+00:00"))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
    except (ValueError, OverflowError, OSError):
        log.debug(kv("bad_timestamp", value=value))
        return None
    return dt.astimezone(timezone.utc).isoformat(timespec="seconds")


def sha256_hex(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


# --------------------------------------------------------------------------- #
# Normalized job
# --------------------------------------------------------------------------- #
@dataclass(slots=True)
class NormalizedJob:
    ats_job_id: str
    title: str
    description: str
    location: str | None
    department: str | None
    employment_type: str | None
    workplace_type: str | None
    compensation: str | None
    url: str | None
    ats_published_at: str | None
    ats_updated_at: str | None
    content_hash: str = ""
    fingerprint: str = ""

    def __post_init__(self) -> None:
        hashed = {
            "v": HASH_SCHEMA_VERSION,
            "title": self.title,
            "description": self.description,
            "location": self.location,
            "department": self.department,
            "employment_type": self.employment_type,
            "workplace_type": self.workplace_type,
            "compensation": self.compensation,
        }
        self.content_hash = sha256_hex(
            json.dumps(hashed, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        )
        self.fingerprint = sha256_hex(f"{self.title.casefold()}|{(self.location or '').casefold()}")

    def to_payload(self, include_content: bool) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "ats_job_id": self.ats_job_id,
            "content_hash": self.content_hash,
            "fingerprint": self.fingerprint,
            "url": self.url,
            "ats_published_at": self.ats_published_at,
            "ats_updated_at": self.ats_updated_at,
        }
        if include_content:
            payload.update(
                title=self.title,
                location=self.location,
                department=self.department,
                employment_type=self.employment_type,
                workplace_type=self.workplace_type,
                compensation=self.compensation,
                description=self.description,
            )
        return payload


@dataclass(slots=True)
class BoardSnapshot:
    jobs: list[NormalizedJob]
    seen_ids: list[str]   # every upstream id, including unparseable postings
    skipped: int          # postings we could not normalize


# --------------------------------------------------------------------------- #
# Provider adapters
# --------------------------------------------------------------------------- #
def _require(cond: bool, message: str) -> None:
    if not cond:
        raise FetchError("parse_error", message)


# Postings that are not jobs: application forms and talent pools ("General
# Application", "Join our Talent Community", "Expression of Interest",
# "Resume Submission", a "Proposal Submission Form"). Dropped before hashing,
# so this never changes the hash of a real job. Titles only; a recruiting
# leader's title ("Director, Talent Network") is kept.
_PLACEHOLDER_TITLE = re.compile(
    r"\b(general|open) (application|applications|interest|resume)\b"
    r"|\bopen applications?\b|\bresume submission\b|\bsubmit your (resume|interest|application)\b"
    r"|\btalent (community|network|pool)\b|\bexpression of interest\b|\bsubmission form\b"
    r"|\bdon.?t see\b|\bcan.?t find a role\b|\bnot seeing the right\b|\bintroduce yourself\b"
    r"|\bregister your interest\b|\bgeneral referral\b|\bsubmitting for a general\b|\bstay in touch\b",
    re.IGNORECASE,
)
_RECRUITING_LEADER = re.compile(r"^(director|head|vp|vice president|manager|lead|recruiter|sourcer)\b[^-\u2013|(]*\btalent\b", re.IGNORECASE)


def is_placeholder_title(title: str) -> bool:
    return bool(_PLACEHOLDER_TITLE.search(title)) and not _RECRUITING_LEADER.search(title)


def _build_snapshot(
    provider: str,
    token: str,
    raw_jobs: Sequence[Any],
    parse: Callable[[dict[str, Any]], NormalizedJob],
) -> BoardSnapshot:
    jobs: dict[str, NormalizedJob] = {}
    seen: dict[str, None] = {}
    skipped = 0
    for raw in raw_jobs:
        raw_id = raw.get("id") if isinstance(raw, dict) else None
        if raw_id is not None and str(raw_id).strip():
            seen.setdefault(str(raw_id).strip(), None)
        try:
            if not isinstance(raw, dict):
                raise TypeError(f"posting is {type(raw).__name__}, not object")
            job = parse(raw)
        except (KeyError, TypeError, ValueError, AttributeError) as exc:
            skipped += 1
            log.warning(kv("posting_skipped", provider=provider, board=token,
                           ats_job_id=raw_id, error=f"{type(exc).__name__}: {exc}"))
            continue
        if is_placeholder_title(job.title):
            # not a job: leave it out, and out of seen_ids so an old row would close
            seen.pop(str(raw_id).strip(), None)
            continue
        jobs[job.ats_job_id] = job  # last one wins on duplicate ids
    return BoardSnapshot(jobs=list(jobs.values()), seen_ids=list(seen), skipped=skipped)


def _job_id(raw: dict[str, Any]) -> str:
    value = raw.get("id")
    if value is None or not str(value).strip():
        raise ValueError("missing id")
    return str(value).strip()


def _title(raw: dict[str, Any], key: str) -> str:
    title = norm_field(raw.get(key))
    if not title:
        raise ValueError("missing title")
    return title


def fetch_greenhouse(http: AtsHttp, token: str) -> BoardSnapshot:
    data = http.get_json(
        f"https://boards-api.greenhouse.io/v1/boards/{quote(token, safe='')}/jobs",
        params={"content": "true"},
    )
    _require(isinstance(data, dict) and isinstance(data.get("jobs"), list),
             "greenhouse: expected object with 'jobs' array")

    def parse(raw: dict[str, Any]) -> NormalizedJob:
        location = raw.get("location") or {}
        return NormalizedJob(
            ats_job_id=_job_id(raw),
            title=_title(raw, "title"),
            # Greenhouse returns entity-escaped HTML in `content`.
            description=html_to_text(html.unescape(raw.get("content") or "")),
            location=norm_field(location.get("name") if isinstance(location, dict) else None),
            department=join_unique(d.get("name") for d in raw.get("departments") or []
                                   if isinstance(d, dict)),
            employment_type=None,
            workplace_type=None,
            compensation=None,
            url=norm_field(raw.get("absolute_url")),
            ats_published_at=to_utc_iso(raw.get("first_published")),
            ats_updated_at=to_utc_iso(raw.get("updated_at")),
        )

    return _build_snapshot("greenhouse", token, data["jobs"], parse)


def _lever_compensation(raw: dict[str, Any]) -> str | None:
    salary = raw.get("salaryRange")
    if isinstance(salary, dict) and (salary.get("min") is not None or salary.get("max") is not None):
        bounds = "-".join(str(salary[k]) for k in ("min", "max") if salary.get(k) is not None)
        return norm_field(" ".join(str(p) for p in (salary.get("currency"), bounds,
                                                    salary.get("interval")) if p))
    return norm_field(raw.get("salaryDescriptionPlain"))


def fetch_lever(http: AtsHttp, token: str) -> BoardSnapshot:
    # Unpaged request returns the full board in one consistent snapshot. Paging
    # with skip/limit can miss a posting if the board changes mid-walk, which
    # would surface as a false closure.
    data = http.get_json(
        f"https://api.lever.co/v0/postings/{quote(token, safe='')}",
        params={"mode": "json"},
    )
    if isinstance(data, dict) and data.get("ok") is False:
        raise FetchError("not_found", f"lever: {data.get('error', 'unknown error')}")
    _require(isinstance(data, list), "lever: expected JSON array")

    def parse(raw: dict[str, Any]) -> NormalizedJob:
        cats = raw.get("categories") or {}
        sections = [html_to_text(raw.get("description"))]
        for block in raw.get("lists") or []:
            if isinstance(block, dict):
                heading = norm_field(block.get("text"))
                body = html_to_text(block.get("content"))
                sections.append("\n".join(p for p in (heading, body) if p))
        sections.append(html_to_text(raw.get("additional")))
        all_locations = cats.get("allLocations") or []
        return NormalizedJob(
            ats_job_id=_job_id(raw),
            title=_title(raw, "text"),
            description=normalize_text("\n\n".join(s for s in sections if s)),
            location=join_unique(all_locations) if all_locations else norm_field(cats.get("location")),
            department=join_unique((cats.get("department"), cats.get("team")), sep=" / ", sort=False),
            employment_type=norm_field(cats.get("commitment")),
            workplace_type=norm_workplace(raw.get("workplaceType")),
            compensation=_lever_compensation(raw),
            url=norm_field(raw.get("hostedUrl")),
            ats_published_at=to_utc_iso(raw.get("createdAt")),
            ats_updated_at=to_utc_iso(raw.get("updatedAt")),
        )

    return _build_snapshot("lever", token, data, parse)


def fetch_ashby(http: AtsHttp, token: str) -> BoardSnapshot:
    data = http.get_json(
        f"https://api.ashbyhq.com/posting-api/job-board/{quote(token, safe='')}",
        params={"includeCompensation": "true"},
    )
    _require(isinstance(data, dict) and isinstance(data.get("jobs"), list),
             "ashby: expected object with 'jobs' array")
    # Unlisted postings are hidden from candidates; treat them as not open.
    listed = [j for j in data["jobs"] if not (isinstance(j, dict) and j.get("isListed") is False)]

    def parse(raw: dict[str, Any]) -> NormalizedJob:
        secondary = [s.get("location") for s in raw.get("secondaryLocations") or [] if isinstance(s, dict)]
        primary = norm_field(raw.get("location"))
        others = join_unique(l for l in secondary if norm_field(l) != primary)
        workplace = norm_workplace(raw.get("workplaceType"))
        if workplace is None and raw.get("isRemote") is True:
            workplace = "remote"
        comp = raw.get("compensation") or {}
        html_body = raw.get("descriptionHtml")
        return NormalizedJob(
            ats_job_id=_job_id(raw),
            title=_title(raw, "title"),
            description=html_to_text(html_body) if html_body else normalize_text(raw.get("descriptionPlain")),
            location="; ".join(p for p in (primary, others) if p) or None,
            department=join_unique((raw.get("department"), raw.get("team")), sep=" / ", sort=False),
            employment_type=norm_field(raw.get("employmentType")),
            workplace_type=workplace,
            compensation=norm_field(comp.get("compensationTierSummary") if isinstance(comp, dict) else None),
            url=norm_field(raw.get("jobUrl")),
            ats_published_at=to_utc_iso(raw.get("publishedAt")),
            ats_updated_at=to_utc_iso(raw.get("updatedAt")),
        )

    return _build_snapshot("ashby", token, listed, parse)


def fetch_gem(http: AtsHttp, token: str) -> BoardSnapshot:
    data = http.get_json(f"https://api.gem.com/job_board/v0/{quote(token, safe='')}/job_posts/")
    _require(isinstance(data, list), "gem: expected JSON array")

    def parse(raw: dict[str, Any]) -> NormalizedJob:
        loc = raw.get("location")
        names = [norm_field(o.get("location", {}).get("name")) for o in raw.get("offices") or []
                 if isinstance(o, dict) and isinstance(o.get("location"), dict)]
        primary = norm_field(loc.get("name")) if isinstance(loc, dict) else None
        location = join_unique([primary] + names, sort=False) if (primary or any(names)) else None
        depts = [d.get("name") for d in raw.get("departments") or [] if isinstance(d, dict)]
        html_body = raw.get("content")
        return NormalizedJob(
            ats_job_id=_job_id(raw),
            title=_title(raw, "title"),
            description=html_to_text(html_body) if html_body else normalize_text(raw.get("content_plain")),
            location=location,
            department=join_unique(depts, sep=" / ", sort=False),
            employment_type=norm_field(raw.get("employment_type")),
            workplace_type=norm_workplace(raw.get("location_type")),
            compensation=None,  # Gem lists pay only inside the description text
            url=norm_field(raw.get("absolute_url")),
            ats_published_at=to_utc_iso(raw.get("first_published_at")),
            ats_updated_at=to_utc_iso(raw.get("updated_at")),
        )

    return _build_snapshot("gem", token, data, parse)


def fetch_workable(http: AtsHttp, token: str) -> BoardSnapshot:
    data = http.get_json(
        f"https://apply.workable.com/api/v1/widget/accounts/{quote(token, safe='')}",
        params={"details": "true"},
    )
    _require(isinstance(data, dict) and isinstance(data.get("jobs"), list),
             "workable: expected object with 'jobs' array")

    def parse(raw: dict[str, Any]) -> NormalizedJob:
        shortcode = raw.get("shortcode")
        if shortcode is None or not str(shortcode).strip():
            raise ValueError("missing id")
        places = []
        for loc in raw.get("locations") or []:
            if isinstance(loc, dict) and not loc.get("hidden"):
                places.append(", ".join(p for p in (norm_field(loc.get("city")), norm_field(loc.get("region")),
                                                    norm_field(loc.get("country"))) if p))
        if not places:
            places = [", ".join(p for p in (norm_field(raw.get("city")), norm_field(raw.get("state")),
                                            norm_field(raw.get("country"))) if p)]
        return NormalizedJob(
            ats_job_id=str(shortcode).strip(),
            title=_title(raw, "title"),
            description=html_to_text(raw.get("description")),
            location=join_unique(places),
            department=norm_field(raw.get("department")),
            employment_type=norm_field(raw.get("employment_type")),
            workplace_type="remote" if raw.get("telecommuting") is True else None,
            compensation=None,
            url=norm_field(raw.get("url")),
            ats_published_at=to_utc_iso(raw.get("published_on")),
            ats_updated_at=None,
        )

    # Workable's list has no "id"; build_snapshot reads raw["id"] for seen ids.
    listed = [dict(j, id=j.get("shortcode")) if isinstance(j, dict) else j for j in data["jobs"]]
    return _build_snapshot("workable", token, listed, parse)


def _recruitee_ts(value: Any) -> str | None:
    # Recruitee sends "2026-11-18 02:04:30 UTC", which fromisoformat rejects.
    if isinstance(value, str) and value.strip().endswith(" UTC"):
        value = value.strip()[:-4].replace(" ", "T") + "+00:00"
    return to_utc_iso(value)


def _recruitee_compensation(raw: dict[str, Any]) -> str | None:
    salary = raw.get("salary")
    if isinstance(salary, dict) and (salary.get("min") is not None or salary.get("max") is not None):
        bounds = "-".join(str(salary[k]) for k in ("min", "max") if salary.get(k) is not None)
        return norm_field(" ".join(str(p) for p in (salary.get("currency"), bounds,
                                                    salary.get("period")) if p))
    return None


def fetch_recruitee(http: AtsHttp, token: str) -> BoardSnapshot:
    # One request per board: the list carries description, requirements, salary and dates.
    data = http.get_json(f"https://{quote(token, safe='')}.recruitee.com/api/offers/")
    _require(isinstance(data, dict) and isinstance(data.get("offers"), list),
             "recruitee: expected object with 'offers' array")
    # Only published offers are visible to candidates; drafts/archived are not open.
    listed = [o for o in data["offers"]
              if not (isinstance(o, dict) and o.get("status") not in (None, "published"))]

    def parse(raw: dict[str, Any]) -> NormalizedJob:
        places = [raw.get("location")]
        for loc in raw.get("locations") or []:
            if isinstance(loc, dict):
                places.append(", ".join(p for p in (norm_field(loc.get("city")), norm_field(loc.get("state")),
                                                    norm_field(loc.get("country"))) if p))
        if not any(norm_field(p) for p in places):
            places = [", ".join(p for p in (norm_field(raw.get("city")), norm_field(raw.get("country"))) if p)]
        if raw.get("remote") is True:
            workplace = "remote"
        elif raw.get("hybrid") is True:
            workplace = "hybrid"
        elif raw.get("on_site") is True:
            workplace = "onsite"
        else:
            workplace = None
        sections = [html_to_text(raw.get("description")), html_to_text(raw.get("requirements"))]
        return NormalizedJob(
            ats_job_id=_job_id(raw),
            title=_title(raw, "title"),
            description=normalize_text("\n\n".join(s for s in sections if s)),
            location=join_unique(places),
            department=norm_field(raw.get("department")),
            employment_type=norm_field(raw.get("employment_type_code")),
            workplace_type=workplace,
            compensation=_recruitee_compensation(raw),
            url=norm_field(raw.get("careers_url")),
            ats_published_at=_recruitee_ts(raw.get("published_at") or raw.get("created_at")),
            ats_updated_at=_recruitee_ts(raw.get("updated_at")),
        )

    return _build_snapshot("recruitee", token, listed, parse)


FETCHERS: dict[str, Callable[[AtsHttp, str], BoardSnapshot]] = {
    "greenhouse": fetch_greenhouse,
    "lever": fetch_lever,
    "ashby": fetch_ashby,
    "gem": fetch_gem,
    "workable": fetch_workable,
    "recruitee": fetch_recruitee,
}


# --------------------------------------------------------------------------- #
# Supabase (PostgREST) client
# --------------------------------------------------------------------------- #
class Supabase:
    """Thin PostgREST client. Every write is a SQL function from schema.sql, so
    retries after an ambiguous failure (timeout after commit) are safe: ingest is
    idempotent and bookkeeping drift is limited to a counter or a log row."""

    def __init__(self, url: str, key: str):
        headers = {
            "apikey": key,
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": USER_AGENT,
        }
        # Legacy service_role keys are JWTs and go in Authorization too; new
        # sb_secret_ keys must only be sent as `apikey`.
        if not key.startswith("sb_"):
            headers["Authorization"] = f"Bearer {key}"
        self._client = httpx.Client(
            base_url=f"{url.rstrip('/')}/rest/v1",
            headers=headers,
            timeout=httpx.Timeout(DB_TIMEOUT_S, connect=HTTP_CONNECT_TIMEOUT_S),
        )

    def close(self) -> None:
        self._client.close()

    def _request(self, method: str, path: str, retry_timeouts: bool = True, **kwargs: Any) -> Any:
        last = ""
        for attempt in range(1, DB_MAX_ATTEMPTS + 1):
            try:
                resp = self._client.request(method, path, **kwargs)
            except httpx.TransportError as exc:
                last = f"{type(exc).__name__}: {exc}"
            else:
                if resp.status_code < 300:
                    return resp.json() if resp.content else None
                last = f"HTTP {resp.status_code}: {resp.text[:500]}"
                if not retry_timeouts and is_statement_timeout(resp.status_code, resp.text):
                    raise StatementTimeout(f"{method} {path} {last}")
                if resp.status_code not in (408, 429, 500, 502, 503, 504):
                    raise DatabaseError(f"{method} {path} {last}")
            if attempt < DB_MAX_ATTEMPTS:
                delay = backoff_delay(attempt)
                log.warning(kv("db_retry", path=path, attempt=attempt, error=last, wait_s=round(delay, 1)))
                time.sleep(delay)
        raise DatabaseError(f"{method} {path} failed after {DB_MAX_ATTEMPTS} attempts: {last}")

    def rpc(self, fn: str, args: dict[str, Any], retry_timeouts: bool = True) -> Any:
        """retry_timeouts=False: raise StatementTimeout at once instead of
        retrying the same call (the caller will split the work)."""
        body = json.dumps(args, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        return self._request("POST", f"/rpc/{fn}", retry_timeouts=retry_timeouts, content=body)

    def active_companies(self, provider: str | None, company_id: int | None,
                         limit: int | None) -> list[dict[str, Any]]:
        params: dict[str, str] = {
            "select": "id,name,ats_provider,ats_board_token",
            "order": "last_scraped_at.asc.nullsfirst,id.asc",
        }
        if company_id is not None:
            params["id"] = f"eq.{company_id}"   # explicit id runs even if inactive
        else:
            params["is_active"] = "is.true"
        if provider:
            params["ats_provider"] = f"eq.{provider}"

        rows: list[dict[str, Any]] = []
        page = 1000  # PostgREST default max-rows
        while True:
            want = page if limit is None else min(page, limit - len(rows))
            if want <= 0:
                break
            batch = self._request("GET", "/companies",
                                  params={**params, "limit": str(want), "offset": str(len(rows))})
            rows.extend(batch)
            if len(batch) < want:
                break
        return rows


# --------------------------------------------------------------------------- #
# Orchestration
# --------------------------------------------------------------------------- #
T = TypeVar("T")


def chunked(items: Sequence[T], size: int) -> Iterator[Sequence[T]]:
    for i in range(0, len(items), size):
        yield items[i:i + size]


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="microseconds")


class Runner:
    def __init__(self, db: Supabase, http: AtsHttp, deadline: Deadline, run_id: int | None):
        self.db = db
        self.http = http
        self.deadline = deadline
        self.run_id = run_id
        self.totals: Counter[str] = Counter()
        self._db_failures_in_a_row = 0
        self._lock = threading.Lock()   # guards totals and the failure streak

    def _bump(self, *keys: str, **amounts: int) -> None:
        with self._lock:
            for k in keys:
                self.totals[k] += 1
            for k, n in amounts.items():
                self.totals[k] += n

    def _db_ok(self) -> None:
        with self._lock:
            self._db_failures_in_a_row = 0

    def _db_failed(self, exc: Exception) -> None:
        with self._lock:
            self._db_failures_in_a_row += 1
            streak = self._db_failures_in_a_row
        if streak >= DB_FATAL_CONSECUTIVE_FAILURES:
            raise DatabaseError(
                f"{streak} consecutive companies failed on DB writes; aborting run"
            ) from exc

    def _record_failure(self, company: dict[str, Any], status: str, error: str,
                        http_status: int | None, started: float) -> None:
        try:
            result = self.db.rpc("record_scrape_failure", {
                "p_company_id": company["id"],
                "p_status": status,
                "p_error": error,
                "p_http_status": http_status,
                "p_run_id": self.run_id,
                "p_duration_ms": int((time.monotonic() - started) * 1000),
            })
        except DatabaseError as exc:
            log.error(kv("failure_not_recorded", company_id=company["id"], error=str(exc)))
            self._db_failed(exc)
            return
        self._db_ok()
        if isinstance(result, dict) and result.get("deactivated"):
            log.warning(kv("company_deactivated", company_id=company["id"],
                           board=company["ats_board_token"], reason=status))

    def _ingest(self, cid: int, token: str, scraped_at: str,
                payload: list[dict[str, Any]]) -> Counter[str]:
        """One ingest RPC; on a statement timeout, halve the chunk and retry each
        half. Safe because a timed-out RPC rolled back entirely and ingest is
        idempotent. Big new boards (every job new, with descriptions) need this
        when several companies write at once."""
        args = {"p_company_id": cid, "p_scraped_at": scraped_at, "p_jobs": payload}
        if len(payload) <= MIN_JOB_CHUNK_SIZE:
            res = self.db.rpc("ingest_job_batch", args)   # normal retries, then DatabaseError
        else:
            try:
                res = self.db.rpc("ingest_job_batch", args, retry_timeouts=False)
            except StatementTimeout:
                half = len(payload) // 2
                log.warning(kv("ingest_split", company_id=cid, board=token, jobs=len(payload), into=half))
                self._bump("ingest_splits")
                merged = self._ingest(cid, token, scraped_at, payload[:half])
                merged.update(self._ingest(cid, token, scraped_at, payload[half:]))  # keeps zero counts
                return merged
        return Counter({k: int(v) for k, v in (res or {}).items()})

    def process(self, company: dict[str, Any]) -> None:
        cid, provider, token = company["id"], company["ats_provider"], company["ats_board_token"]
        started = time.monotonic()
        scraped_at = utc_now_iso()

        fetcher = FETCHERS.get(provider)
        if fetcher is None:
            log.error(kv("unsupported_provider", company_id=cid, provider=provider))
            self._record_failure(company, "parse_error", f"unsupported provider {provider!r}", None, started)
            self._bump("failed")
            return

        try:
            snapshot = fetcher(self.http, token)
        except FetchError as exc:
            log.warning(kv("company_fetch_failed", company_id=cid, provider=provider, board=token,
                           status=exc.status, http_status=exc.http_status, error=str(exc)))
            self._record_failure(company, exc.status, str(exc), exc.http_status, started)
            self._bump("failed", f"failed_{exc.status}")
            return

        try:
            existing = self.db.rpc("get_company_job_hashes", {"p_company_id": cid}) or {}
            counts: Counter[str] = Counter()
            for chunk in chunked(snapshot.jobs, JOB_CHUNK_SIZE):
                payload = [j.to_payload(include_content=existing.get(j.ats_job_id) != j.content_hash)
                           for j in chunk]
                counts.update(self._ingest(cid, token, scraped_at, payload))
            counts["skipped"] = snapshot.skipped
            final = self.db.rpc("finalize_company_scrape", {
                "p_company_id": cid,
                "p_scraped_at": scraped_at,
                "p_seen_ids": snapshot.seen_ids,
                "p_counts": dict(counts),
                "p_run_id": self.run_id,
                "p_duration_ms": int((time.monotonic() - started) * 1000),
            }) or {}
        except DatabaseError as exc:
            # Chunks already committed are valid; closures only happen in finalize,
            # so a half-ingested company never produces false closures.
            log.error(kv("company_ingest_failed", company_id=cid, provider=provider, board=token,
                         error=str(exc)))
            # If the DB is actually down, recording the failure fails too and
            # _record_failure trips the fatal threshold.
            self._bump("failed", "failed_db_error")
            self._record_failure(company, "db_error", str(exc), None, started)
            return

        self._db_ok()
        self._bump("succeeded", **{f"jobs_{k}": counts.get(k, 0)
                                   for k in ("new", "changed", "unchanged", "reopened", "skipped")},
                   jobs_closed=int(final.get("closed", 0)))
        log.info(kv("company_ok", company_id=cid, provider=provider, board=token,
                    status=final.get("status"), seen=len(snapshot.seen_ids),
                    new=counts["new"], changed=counts["changed"], unchanged=counts["unchanged"],
                    reopened=counts["reopened"], closed=final.get("closed"),
                    skipped=snapshot.skipped or None,
                    ms=int((time.monotonic() - started) * 1000)))

    def _one(self, company: dict[str, Any]) -> None:
        self.deadline.check()
        self._bump("attempted")
        try:
            self.process(company)
        except (BudgetExhausted, ShutdownRequested, DatabaseError):
            raise
        except Exception as exc:  # parser bug on an unexpected payload: isolate it
            log.exception(kv("company_unexpected_error", company_id=company.get("id"),
                             board=company.get("ats_board_token")))
            self._bump("failed")
            self._record_failure(company, "parse_error",
                                 f"{type(exc).__name__}: {exc}", None, time.monotonic())

    def run(self, companies: Sequence[dict[str, Any]], batch_size: int, workers: int = 1) -> None:
        """Scrape companies with `workers` threads. Companies are independent in the
        DB (each ingest locks its own companies row), so order only matters for
        which ones a time budget cuts off: oldest-scraped are submitted first.
        The first budget / shutdown / fatal DB error stops new work, wakes sleeping
        workers and is re-raised here once in-flight companies have returned."""
        total = len(companies)
        done = 0
        pool = ThreadPoolExecutor(max_workers=max(1, workers), thread_name_prefix="scrape")
        try:
            futures = [pool.submit(self._one, c) for c in companies]
            for fut in as_completed(futures):
                fut.result()
                done += 1
                if done % batch_size == 0 or done == total:
                    with self._lock:
                        snapshot = dict(sorted(self.totals.items()))
                    log.info(kv("progress", done=f"{done}/{total}", **snapshot))
        except BaseException:
            self.deadline.stop()
            raise
        finally:
            pool.shutdown(wait=True, cancel_futures=True)


# --------------------------------------------------------------------------- #
# Entry points
# --------------------------------------------------------------------------- #
def offline_check(boards: list[str]) -> int:
    """Fetch and normalize boards without touching the database."""
    http = AtsHttp(Deadline(None))
    exit_code = 0
    try:
        for spec in boards:
            provider, _, token = spec.partition(":")
            if provider not in FETCHERS or not token:
                log.error(kv("bad_board_spec", spec=spec, expected="provider:token"))
                exit_code = 2
                continue
            try:
                snap = FETCHERS[provider](http, token)
            except FetchError as exc:
                log.error(kv("board_failed", board=spec, status=exc.status,
                             http_status=exc.http_status, error=str(exc)))
                exit_code = exit_code or 1
                continue
            sample = snap.jobs[0] if snap.jobs else None
            log.info(kv("board_ok", board=spec, jobs=len(snap.jobs), seen=len(snap.seen_ids),
                        skipped=snap.skipped))
            if sample:
                preview = {k: v for k, v in sample.to_payload(True).items() if k != "description"}
                preview["description_chars"] = len(sample.description)
                preview["description_head"] = sample.description[:160]
                print(json.dumps(preview, indent=2, ensure_ascii=False))
    finally:
        http.close()
    return exit_code


def parse_args(argv: list[str] | None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Ingest ATS job boards into Supabase with CDC.")
    p.add_argument("--provider", choices=sorted(FETCHERS), help="only this ATS")
    p.add_argument("--company-id", type=int, help="only this company (runs even if inactive)")
    p.add_argument("--limit", type=int, help="max companies this run")
    p.add_argument("--batch-size", type=int, default=COMPANY_BATCH_SIZE,
                   help="log progress every N finished companies")
    p.add_argument("--workers", type=int, default=DEFAULT_WORKERS,
                   help=f"companies scraped in parallel (default {DEFAULT_WORKERS})")
    p.add_argument("--host-interval", type=float, default=HOST_MIN_INTERVAL_S,
                   help=f"min seconds between request starts to one ATS host "
                        f"(default {HOST_MIN_INTERVAL_S}); slows down further on 429")
    p.add_argument("--time-budget", type=float, default=None,
                   help="seconds; stop starting new work after this (set below the CI timeout)")
    p.add_argument("--board", action="append", metavar="PROVIDER:TOKEN",
                   help="offline fetch test, no DB; repeatable")
    p.add_argument("-v", "--verbose", action="store_true")
    args = p.parse_args(argv)
    if args.batch_size < 1:
        p.error("--batch-size must be >= 1")
    if args.workers < 1:
        p.error("--workers must be >= 1")
    if args.host_interval < 0:
        p.error("--host-interval must be >= 0")
    if args.limit is not None and args.limit < 1:
        p.error("--limit must be >= 1")
    if args.time_budget is not None and args.time_budget <= 0:
        p.error("--time-budget must be > 0")
    return args


def _on_signal(signum: int, _frame: Any) -> None:
    raise ShutdownRequested(signal.Signals(signum).name)


def main(argv: list[str] | None = None) -> int:
    local_env.load()
    args = parse_args(argv)
    setup_logging(args.verbose)

    if args.board:
        return offline_check(args.board)

    url = os.environ.get("SUPABASE_URL", "").strip()
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not url or not key:
        log.error("config_error SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set")
        return 2
    parts = urlsplit(url)
    if parts.scheme != "https" or not parts.hostname or parts.path.strip("/"):
        log.error("config_error SUPABASE_URL must look like https://<project-ref>.supabase.co "
                  "(got %r)", url)
        return 2

    signal.signal(signal.SIGTERM, _on_signal)
    signal.signal(signal.SIGINT, _on_signal)

    deadline = Deadline(args.time_budget)
    db = Supabase(url, key)
    http = AtsHttp(deadline, args.host_interval)
    run_id: int | None = None
    run_status, notes, exit_code = "completed", None, 0
    runner: Runner | None = None

    try:
        companies = db.active_companies(args.provider, args.company_id, args.limit)
        run_id = db.rpc("start_scrape_run", {
            "p_trigger": os.environ.get("SCRAPE_TRIGGER", "manual"),
            "p_git_sha": os.environ.get("GITHUB_SHA"),
        })
        log.info(kv("run_started", run_id=run_id, companies=len(companies), workers=args.workers,
                    host_interval_s=args.host_interval, time_budget_s=args.time_budget))
        runner = Runner(db, http, deadline, run_id)
        runner.run(companies, args.batch_size, args.workers)
    except BudgetExhausted as exc:
        run_status, notes = "aborted", f"time budget: {exc}"
        log.warning(kv("run_stopped_budget", reason=str(exc)))
    except ShutdownRequested as exc:
        run_status, notes, exit_code = "aborted", f"signal {exc}", 130
        log.warning(kv("run_interrupted", signal=str(exc)))
    except DatabaseError as exc:
        run_status, notes, exit_code = "failed", str(exc)[:2000], 1
        log.error(kv("run_failed_db", error=str(exc)))
    finally:
        if run_id is not None:
            try:
                db.rpc("finish_scrape_run", {"p_run_id": run_id, "p_status": run_status, "p_notes": notes})
            except DatabaseError as exc:
                log.error(kv("run_finish_not_recorded", run_id=run_id, error=str(exc)))
        totals = dict(sorted(runner.totals.items())) if runner else {}
        log.info(kv("run_finished", run_id=run_id, status=run_status, **totals))
        http.close()
        db.close()

    return exit_code


if __name__ == "__main__":
    sys.exit(main())
