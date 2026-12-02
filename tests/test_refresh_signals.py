"""refresh_signals.py: step order, chunking, 504 handling, fallback. No network."""

from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import refresh_signals as rs  # noqa: E402


def client(handler) -> httpx.Client:
    return httpx.Client(base_url="http://db/rest/v1", transport=httpx.MockTransport(handler))


def no_sleep(_s: float) -> None:
    pass


class RefreshStepsTest(unittest.TestCase):
    def test_order_and_chunking(self):
        calls: list[str] = []
        version_answers = iter([500, 500, 7])

        def handler(req: httpx.Request) -> httpx.Response:
            name = req.url.path.rsplit("/", 1)[1]
            calls.append(name)
            if name == "fill_job_version_changes":
                self.assertEqual(json.loads(req.content), {"p_limit": 500})
                return httpx.Response(200, json=next(version_answers))
            if name == "refresh_signals_core":
                return httpx.Response(200, json={"rows": 5, "seconds": 1.0})
            return httpx.Response(200, json=0)

        report = rs.run(client(handler), sleep=no_sleep)
        self.assertEqual(calls, ["fill_job_text_flags", "fill_enrichment_facts",
                                 "fill_job_version_changes", "fill_job_version_changes",
                                 "fill_job_version_changes", "refresh_signals_core",
                                 "refresh_skill_demand"])
        by_step = {r["step"]: r for r in report}
        self.assertEqual(by_step["fill_job_version_changes"]["result"], 1007)
        self.assertEqual(by_step["fill_job_version_changes"]["calls"], 3)
        self.assertEqual(by_step["refresh_signals_core"]["result"], {"rows": 5, "seconds": 1.0})

    def test_chunk_cap(self):
        def handler(req: httpx.Request) -> httpx.Response:
            name = req.url.path.rsplit("/", 1)[1]
            return httpx.Response(200, json=5000 if name == "fill_job_text_flags" else 0)

        report = rs.run(client(handler), sleep=no_sleep)
        self.assertEqual(report[0]["calls"], rs.MAX_CHUNKS)

    def test_504_waits_then_retries(self):
        waits: list[float] = []
        answers = iter([httpx.Response(504, text="gateway"), httpx.Response(200, json=3)])

        def handler(req: httpx.Request) -> httpx.Response:
            return next(answers)

        result, _ = rs.call_step(client(handler), "fill_enrichment_facts", {}, sleep=waits.append)
        self.assertEqual(result, 3)
        self.assertEqual(waits, [rs.WAIT_AFTER_CUTOFF])

    def test_client_timeout_counts_like_504(self):
        answers = iter([None, httpx.Response(200, json=1)])

        def handler(req: httpx.Request) -> httpx.Response:
            a = next(answers)
            if a is None:
                raise httpx.ReadTimeout("slow", request=req)
            return a

        self.assertEqual(rs.call_step(client(handler), "x", {}, sleep=no_sleep)[0], 1)

    def test_gives_up_after_tries(self):
        with self.assertRaises(rs.StepFailed):
            rs.call_step(client(lambda req: httpx.Response(504)), "x", {}, sleep=no_sleep)

    def test_other_errors_fail_at_once(self):
        n = []

        def handler(req: httpx.Request) -> httpx.Response:
            n.append(1)
            return httpx.Response(400, json={"code": "22023", "message": "bad"})

        with self.assertRaises(rs.StepFailed):
            rs.call_step(client(handler), "x", {}, sleep=no_sleep)
        self.assertEqual(len(n), 1)

    def test_fallback_when_core_function_missing(self):
        calls: list[str] = []

        def handler(req: httpx.Request) -> httpx.Response:
            name = req.url.path.rsplit("/", 1)[1]
            calls.append(name)
            if name == "refresh_signals_core":
                return httpx.Response(404, json={"code": "PGRST202", "message": "not found"})
            if name == "refresh_signals":
                return httpx.Response(200, json={"rows": 9})
            return httpx.Response(200, json=0)

        report = rs.run(client(handler), sleep=no_sleep)
        self.assertEqual(calls[-1], "refresh_signals")
        self.assertNotIn("refresh_skill_demand", calls)   # included in refresh_signals()
        self.assertEqual(report[-1]["step"], "refresh_signals (fallback)")

    def test_core_called_again_while_companies_left(self):
        answers = iter([
            {"companies_done": 300, "companies_left": 600, "rows_deleted": 10, "rows_inserted": 12, "seconds": 60.1},
            {"companies_done": 600, "companies_left": 0, "rows_deleted": 5, "rows_inserted": 5, "seconds": 41.0},
        ])
        bodies: list[dict] = []

        def handler(req: httpx.Request) -> httpx.Response:
            name = req.url.path.rsplit("/", 1)[1]
            if name == "refresh_signals_core":
                bodies.append(json.loads(req.content))
                return httpx.Response(200, json=next(answers))
            return httpx.Response(200, json=0)

        by_step = {r["step"]: r for r in rs.run(client(handler), sleep=no_sleep)}
        core = by_step["refresh_signals_core"]
        self.assertEqual(core["calls"], 2)
        self.assertEqual(bodies, [{"p_seconds": 60}, {"p_seconds": 60}])
        self.assertEqual(core["result"], {"companies_done": 900, "rows_deleted": 15,
                                          "rows_inserted": 17, "companies_left": 0})
        self.assertIn("refresh_skill_demand", by_step)

    def test_core_busy_stops_the_step(self):
        n = []

        def handler(req: httpx.Request) -> httpx.Response:
            name = req.url.path.rsplit("/", 1)[1]
            if name == "refresh_signals_core":
                n.append(1)
                return httpx.Response(200, json={"busy": True, "companies_left": 40})
            return httpx.Response(200, json=0)

        by_step = {r["step"]: r for r in rs.run(client(handler), sleep=no_sleep)}
        self.assertEqual(len(n), 1)
        self.assertEqual(by_step["refresh_signals_core"]["result"]["companies_left"], 40)

    def test_old_full_refresh_core_without_arguments(self):
        bodies: list[dict] = []

        def handler(req: httpx.Request) -> httpx.Response:
            name = req.url.path.rsplit("/", 1)[1]
            if name == "refresh_signals_core":
                body = json.loads(req.content)
                bodies.append(body)
                if body:   # only the no-argument version exists
                    return httpx.Response(404, json={"code": "PGRST202", "message": "not found"})
                return httpx.Response(200, json={"rows": 5, "seconds": 40.0})
            return httpx.Response(200, json=0)

        by_step = {r["step"]: r for r in rs.run(client(handler), sleep=no_sleep)}
        self.assertEqual(bodies, [{"p_seconds": 60}, {}])
        self.assertEqual(by_step["refresh_signals_core"]["result"], {"rows": 5, "seconds": 40.0})
        self.assertEqual(by_step["refresh_signals_core"]["calls"], 1)

    def test_summary(self):
        md = rs.summary_markdown([{"step": "a", "calls": 1, "seconds": 2.5, "result": 0}])
        self.assertIn("| a | 1 | 2.5 | 0 |", md)
        self.assertIn("Total: 2.5 s", md)


if __name__ == "__main__":
    unittest.main()
