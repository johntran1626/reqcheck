# ReqCheck

**Every job posting has a history. ReqCheck records it.**

ReqCheck reads the public job boards of about 3,000 tech companies every day, on
Greenhouse, Lever, Ashby, Gem, Workable and Recruitee. It records every real
change to every posting: when it opened, when the pay range moved, when the title
or location changed, when it closed and when it came back. Job seekers see how
long a role has been open and what changed. Recruiters and investors see how a
company is hiring.

Live at **[getreqcheck.com](https://getreqcheck.com)**.

![ReqCheck home page: "The history behind job postings." beside an example posting whose title, pay range and experience requirement changed](docs/img/home.png)

![A job page: days open, reposts, listed pay and experience asked, above a timeline of changes with the before and after of each](docs/img/job.png)

## Scale

As of December 11, 2026:

| | |
|---|---|
| Companies tracked | ~3,000 |
| Open postings | ~120,000 |
| Changes recorded in a week | ~38,000 |
| Job board platforms | 6 |

## How it works

```
ATS job boards ──► scraper ──► normalize + hash ──► ingest RPC ──► Postgres
(6 platforms)       (parallel,    (sha256 of the       (one locked      jobs (current)
                     per-host      fields that          transaction     job_versions (append-only)
                     rate limit)   matter)              per company)    scrape_runs / events
                                                                              │
             LLM extraction (pay, years, level, skills; every number must     │
             be quoted from the posting, or it is rejected) ◄─────────────────┤
                                                                              ▼
                     incremental signal refresh (only companies that changed)
                                                                              │
             Next.js on Cloudflare Workers ◄── least-privilege DB role ◄──────┘
             (edge page cache, stale copy served if a render fails)
```

## Engineering decisions worth a look

**Change data capture with a content hash** ([`ats_scraper.py`](ats_scraper.py), [`schema.sql`](schema.sql))
- Each posting is normalized: HTML is converted to text, whitespace and Unicode
  are cleaned, and the fields are joined in a fixed order. The result is hashed
  with sha256.
- A new version is written only when the hash changes, so running the scrape
  twice in a row reports zero changes.
- URLs and the board's own "updated" timestamps are left out of the hash on
  purpose. Boards bump those without changing anything, and reposts are counted
  separately.
- [`tests/test_hash_stability.py`](tests/test_hash_stability.py) pins golden
  hashes. A refactor that silently changes hashes would write a duplicate version
  for all 100k+ postings into an append-only table, and that test fails first.

**A board outage is not a mass layoff** ([`schema.sql`](schema.sql))
- A board that suddenly returns zero jobs, or would close more than half of a
  company's open postings (when it had at least ten), has its closures held back.
- A fetch or parse failure is recorded as a failure, never as closed jobs.

**A parallel scraper that stays polite** ([`ats_scraper.py`](ats_scraper.py), [`tests/test_concurrency.py`](tests/test_concurrency.py))
- Eight worker threads share one minimum gap between requests per ATS host. The
  gap doubles on HTTP 429.
- Each company is ingested inside its own advisory-locked database function, so
  parallel workers can't interleave writes for the same company.
- If an ingest call hits a statement timeout, the batch is halved and retried
  ([`tests/test_ingest_split.py`](tests/test_ingest_split.py)). Adding 600 new
  companies in one run needs no manual retries.
- Throughput is about 5 minutes per 1,000 boards, with no 429s.

**Incremental refresh of derived data** ([`refresh_signals.py`](refresh_signals.py))
- The signal tables used to be rebuilt in full every night. At ~77k postings that
  approached the API gateway's 125-second cutoff.
- Now triggers mark a company "dirty" when one of its postings changes. Only
  columns that feed the signals count; a `last_seen_at`-only update doesn't.
- The refresh recomputes only dirty companies, in time-boxed chunks, and writes
  only the rows that differ. On a typical day that step now takes under a second;
  the full rebuild took up to 70 seconds.
- The Python driver calls one step per request, waits and retries on gateway
  timeouts, and warns when a step gets slow.

**LLM output that can't invent numbers**
- A model reads each posting once per distinct content hash and returns a strict
  JSON schema.
- Every pay, years-of-experience or visa fact must include a verbatim quote from
  the posting, and every number must appear in that quote. Otherwise the fact is
  rejected and logged.
- The raw model output is stored. Validator fixes can then be re-applied to all
  stored rows without paying for new calls.
- LLM output is never hashed, because it isn't deterministic.

**Least-privilege site access**
- The website's database login can only execute a fixed set of
  `SECURITY DEFINER` functions in a separate schema, with a short statement
  timeout.
- It can't read a table directly.
- Connections run through Cloudflare Hyperdrive, because the Workers runtime
  won't trust the database pooler's private CA.

**Edge cache with a safety net** ([`web/worker.ts`](web/worker.ts))
- Pages are cached at the edge for an hour.
- If a render fails or is slow, the last good copy is served instead of an error
  page.
- The health endpoint (`/status`) is never served from that backup copy, so
  uptime monitoring stays honest.

**Scheduling that doesn't trust one clock** ([`web/worker.ts`](web/worker.ts), [`docs/workflows/scrape.yml`](docs/workflows/scrape.yml))
- GitHub's cron fired hours late, or not at all, for this repository.
- A Cloudflare Worker cron dispatches the workflow on time, and GitHub's own cron
  stays on as a backup.
- A gate job skips a run if a scrape already completed in the last 10 hours, so
  the two timers never double-scrape.

**Backups that are actually restored**
- Every week, tables are exported to R2 object storage
  ([`backup_export.py`](backup_export.py)).
- A separate workflow restores the newest backup into a throwaway Postgres
  ([`backup_restore.py`](backup_restore.py)). It checks row counts, foreign keys
  and checksums, and fails if the newest backup is more than 10 days old.

**Product rules enforced in code**
- The site states dated facts with a source: "open 44 days", "pay range raised
  on Nov 27". It never gives verdicts, scores or "ghost job" labels.
- Pasted links (Greenhouse, Lever, Ashby) are parsed, never fetched, so there's
  no SSRF.
- LinkedIn and Indeed are never scraped.

## Stack

Python 3.13 + `httpx` (the only runtime dependency; tests use the standard
library only) · PostgreSQL 17 on Supabase · Next.js 16 + React 19 on Cloudflare
Workers (OpenNext) · GitHub Actions · Cloudflare R2, Turnstile and Hyperdrive.

## What's in this repository

This is a portfolio copy of the public parts of the production code.
- **Included:** the scraper and change tracking, the base schema, the signal
  refresh driver, backup and restore, the public pages of the website, and the
  workflows. The workflows are in [`docs/workflows/`](docs/workflows/), so they
  don't run here.
- **Not included:** accounts, billing, teams, alerts, exports and the API, the
  signal and enrichment SQL, the extraction prompt, company discovery, company logos and
  the tracked-company list.

Some files import those missing parts. The `web/` folder is here to be read: it
won't build or run on its own, and the pipeline won't run end to end. The tests
and the single-board fetch below do work.

```sh
python -m unittest discover -s tests -v                    # scraper, hashing, concurrency, refresh, backup
python ats_scraper.py --board greenhouse:stripe            # fetch + normalize one public board, no database
cd web && npm install && npm test                          # URL parsing, search, history, edge cache
```

© ReqCheck. All rights reserved. Shown for review, not licensed for reuse.
