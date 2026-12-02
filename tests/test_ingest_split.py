"""Ingest chunks that hit the DB statement timeout are halved and retried. No network, no DB."""

import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import ats_scraper as s  # noqa: E402
from test_concurrency import make_job  # noqa: E402


class TimeoutDb:
    """ingest_job_batch times out above `limit` jobs; records every call."""

    def __init__(self, limit: int, always: bool = False):
        self.limit = limit
        self.always = always
        self.ingest_sizes: list[tuple[int, bool]] = []
        self.ingested: list[str] = []
        self.finals: list[dict] = []

    def rpc(self, fn, args, retry_timeouts=True):
        if fn == "get_company_job_hashes":
            return {}
        if fn == "ingest_job_batch":
            jobs = args["p_jobs"]
            self.ingest_sizes.append((len(jobs), retry_timeouts))
            if self.always or len(jobs) > self.limit:
                if retry_timeouts:
                    raise s.DatabaseError("failed after 4 attempts: 57014")
                raise s.StatementTimeout("57014")
            self.ingested += [j["ats_job_id"] for j in jobs]
            return {"new": len(jobs), "changed": 0}
        if fn == "finalize_company_scrape":
            self.finals.append(args)
            return {"status": "ok", "closed": 0}
        return {}


class IngestSplitTest(unittest.TestCase):
    def run_company(self, db, n_jobs):
        jobs = [make_job(i) for i in range(n_jobs)]

        def fetch(http, token):
            return s.BoardSnapshot(jobs=jobs, seen_ids=[j.ats_job_id for j in jobs], skipped=0)

        with mock.patch.dict(s.FETCHERS, {"fake": fetch}):
            runner = s.Runner(db, http=None, deadline=s.Deadline(None), run_id=1)
            runner.process({"id": 7, "name": "c", "ats_provider": "fake", "ats_board_token": "t"})
        return runner

    def test_timed_out_chunk_is_halved_until_it_fits(self):
        db = TimeoutDb(limit=30)
        runner = self.run_company(db, 250)
        self.assertEqual(sorted(db.ingested, key=int), [str(i) for i in range(250)])  # each job once
        self.assertEqual(runner.totals["succeeded"], 1)
        self.assertEqual(runner.totals["jobs_new"], 250)
        self.assertGreater(runner.totals["ingest_splits"], 0)
        self.assertEqual(db.finals[0]["p_counts"]["new"], 250)
        self.assertEqual(db.finals[0]["p_counts"]["changed"], 0)   # zero counts survive the merge
        self.assertTrue(all(size <= 100 for size, _ in db.ingest_sizes))

    def test_no_split_when_nothing_times_out(self):
        db = TimeoutDb(limit=1000)
        runner = self.run_company(db, 250)
        self.assertEqual([size for size, _ in db.ingest_sizes], [100, 100, 50])
        self.assertEqual(runner.totals["ingest_splits"], 0)

    def test_gives_up_at_min_chunk_and_records_failure(self):
        db = TimeoutDb(limit=0, always=True)
        runner = self.run_company(db, 40)
        self.assertEqual(runner.totals["failed_db_error"], 1)
        self.assertEqual(db.finals, [])                         # no finalize -> no false closures
        smallest = min(size for size, _ in db.ingest_sizes)
        self.assertLessEqual(smallest, s.MIN_JOB_CHUNK_SIZE)
        # the smallest chunks used the normal retrying call
        self.assertTrue(all(retry for size, retry in db.ingest_sizes if size <= s.MIN_JOB_CHUNK_SIZE))


class StatementTimeoutDetectionTest(unittest.TestCase):
    def test_detects_postgrest_57014(self):
        body = '{"code":"57014","details":null,"hint":null,"message":"canceling statement due to statement timeout"}'
        self.assertTrue(s.is_statement_timeout(500, body))
        self.assertFalse(s.is_statement_timeout(500, '{"code":"23505"}'))
        self.assertFalse(s.is_statement_timeout(503, body))


class SupabaseFailFastTest(unittest.TestCase):
    BODY = '{"code":"57014","message":"canceling statement due to statement timeout"}'

    def client(self, responses):
        import httpx
        calls = []

        def handler(request):
            calls.append(request.url.path)
            status, body = responses[min(len(calls) - 1, len(responses) - 1)]
            return httpx.Response(status, text=body)

        db = s.Supabase("https://example.invalid", "sb_secret_test")
        db._client = httpx.Client(base_url="https://example.invalid/rest/v1", transport=httpx.MockTransport(handler))
        return db, calls

    def test_fail_fast_raises_statement_timeout_without_retrying(self):
        db, calls = self.client([(500, self.BODY)])
        with mock.patch.object(s.time, "sleep") as sleep:
            with self.assertRaises(s.StatementTimeout):
                db.rpc("ingest_job_batch", {"p_jobs": []}, retry_timeouts=False)
        self.assertEqual(len(calls), 1)
        sleep.assert_not_called()

    def test_default_still_retries_timeouts(self):
        db, calls = self.client([(500, self.BODY), (200, '{"new": 1}')])
        with mock.patch.object(s.time, "sleep"):
            self.assertEqual(db.rpc("ingest_job_batch", {"p_jobs": []}), {"new": 1})
        self.assertEqual(len(calls), 2)

    def test_fail_fast_still_retries_other_5xx(self):
        db, calls = self.client([(503, "busy"), (200, "{}")])
        with mock.patch.object(s.time, "sleep"):
            self.assertEqual(db.rpc("ingest_job_batch", {"p_jobs": []}, retry_timeouts=False), {})
        self.assertEqual(len(calls), 2)


if __name__ == "__main__":
    unittest.main()
