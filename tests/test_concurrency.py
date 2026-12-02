"""Parallel scraping: throttle spacing, runner totals, clean stops. No network, no DB."""

import os
import sys
import threading
import time
import unittest
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import ats_scraper as s  # noqa: E402


def make_job(i: int) -> s.NormalizedJob:
    return s.NormalizedJob(
        ats_job_id=str(i), title=f"Job {i}", description="d", location=None, department=None,
        employment_type=None, workplace_type=None, compensation=None, url=None,
        ats_published_at=None, ats_updated_at=None,
    )


class FakeDb:
    """Records RPCs; ingest reports every job as new."""

    def __init__(self, fail_ingest: bool = False):
        self.fail_ingest = fail_ingest
        self.lock = threading.Lock()
        self.calls: list[tuple[str, dict]] = []

    def rpc(self, fn, args, retry_timeouts=True):
        with self.lock:
            self.calls.append((fn, args))
        if self.fail_ingest and fn in ("ingest_job_batch", "record_scrape_failure"):
            raise s.DatabaseError("db down")
        if fn == "get_company_job_hashes":
            return {}
        if fn == "ingest_job_batch":
            return {"new": len(args["p_jobs"])}
        if fn == "finalize_company_scrape":
            return {"status": "ok", "closed": 0}
        return {}


def companies(n: int) -> list[dict]:
    return [{"id": i, "name": f"c{i}", "ats_provider": "fake", "ats_board_token": f"t{i}"}
            for i in range(n)]


class ThrottleTest(unittest.TestCase):
    def test_request_starts_to_one_host_stay_spaced_across_threads(self):
        http = s.AtsHttp(s.Deadline(None), min_interval_s=0.05)
        starts: list[float] = []
        lock = threading.Lock()

        def hit():
            http._throttle("example.com")
            with lock:
                starts.append(time.monotonic())

        threads = [threading.Thread(target=hit) for _ in range(6)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        http.close()
        starts.sort()
        gaps = [b - a for a, b in zip(starts, starts[1:])]
        self.assertTrue(all(g >= 0.04 for g in gaps), gaps)  # small slack for timer jitter

    def test_hosts_do_not_wait_on_each_other(self):
        http = s.AtsHttp(s.Deadline(None), min_interval_s=5.0)
        t0 = time.monotonic()
        http._throttle("a.example")
        http._throttle("b.example")
        http.close()
        self.assertLess(time.monotonic() - t0, 1.0)


class RunnerTest(unittest.TestCase):
    def setUp(self):
        self.fetched: list[str] = []
        self.active = 0
        self.peak = 0
        self.lock = threading.Lock()

        def fake_fetch(http, token):
            with self.lock:
                self.active += 1
                self.peak = max(self.peak, self.active)
            time.sleep(0.02)
            with self.lock:
                self.active -= 1
                self.fetched.append(token)
            return s.BoardSnapshot(jobs=[make_job(1), make_job(2)], seen_ids=["1", "2"], skipped=0)

        patcher = mock.patch.dict(s.FETCHERS, {"fake": fake_fetch})
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_parallel_run_processes_every_company_once_with_exact_totals(self):
        db = FakeDb()
        runner = s.Runner(db, http=None, deadline=s.Deadline(None), run_id=1)
        runner.run(companies(40), batch_size=10, workers=8)
        self.assertEqual(sorted(self.fetched), sorted(f"t{i}" for i in range(40)))
        self.assertEqual(runner.totals["attempted"], 40)
        self.assertEqual(runner.totals["succeeded"], 40)
        self.assertEqual(runner.totals["jobs_new"], 80)
        self.assertGreater(self.peak, 1, "expected companies to overlap")
        finals = [a["p_company_id"] for fn, a in db.calls if fn == "finalize_company_scrape"]
        self.assertEqual(sorted(finals), list(range(40)))

    def test_single_worker_is_sequential(self):
        runner = s.Runner(FakeDb(), http=None, deadline=s.Deadline(None), run_id=1)
        runner.run(companies(5), batch_size=10, workers=1)
        self.assertEqual(self.peak, 1)
        self.assertEqual(runner.totals["succeeded"], 5)

    def test_db_outage_aborts_run_and_stops_new_work(self):
        runner = s.Runner(FakeDb(fail_ingest=True), http=None, deadline=s.Deadline(None), run_id=1)
        with self.assertRaises(s.DatabaseError):
            runner.run(companies(200), batch_size=10, workers=4)
        self.assertLess(runner.totals["attempted"], 200)

    def test_time_budget_stops_cleanly(self):
        deadline = s.Deadline(0.1)
        runner = s.Runner(FakeDb(), http=None, deadline=deadline, run_id=1)
        with self.assertRaises(s.BudgetExhausted):
            runner.run(companies(500), batch_size=10, workers=2)
        self.assertLess(runner.totals["attempted"], 500)


class DeadlineTest(unittest.TestCase):
    def test_stop_wakes_a_sleeping_worker(self):
        d = s.Deadline(None)
        threading.Timer(0.05, d.stop).start()
        t0 = time.monotonic()
        with self.assertRaises(s.ShutdownRequested):
            d.sleep(30)
        self.assertLess(time.monotonic() - t0, 5)


if __name__ == "__main__":
    unittest.main()
