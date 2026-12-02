"""backup_export.py: keyset paging, complete files, truncation detection. No network."""

import gzip
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import httpx

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import backup_export as b  # noqa: E402


def fake_db(rows, counted=None, drop_after=None):
    """PostgREST stand-in for one table: supports id=gt.N, order=id.asc, limit, count=exact."""
    calls = []

    def handler(request):
        q = dict(request.url.params)
        calls.append(q)
        if request.headers.get("Prefer") == "count=exact":
            n = len(rows) if counted is None else counted
            return httpx.Response(200, json=rows[:1], headers={"Content-Range": f"0-0/{n}"})
        last = int(q["id"].removeprefix("gt."))
        limit = int(q["limit"])
        visible = rows if drop_after is None else [r for r in rows if r["id"] <= drop_after]
        page = [r for r in visible if r["id"] > last][:limit]
        return httpx.Response(200, json=page)

    return httpx.Client(base_url="https://x.invalid/rest/v1", transport=httpx.MockTransport(handler)), calls


class ExportTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())

    def read(self, table):
        with gzip.open(self.tmp / f"{table}.ndjson.gz", "rt", encoding="utf-8") as f:
            return [json.loads(line) for line in f]

    def test_pages_by_id_and_writes_every_row_once(self):
        rows = [{"id": i, "title": f"Job {i} – ünïcode"} for i in range(1, 2501, 2)]  # gaps in ids
        db, calls = fake_db(rows)
        info = b.export_table(db, "jobs", self.tmp, page_size=100)
        self.assertEqual(self.read("jobs"), rows)
        self.assertEqual(info["rows"], len(rows))
        self.assertEqual(info["max_id"], rows[-1]["id"])
        page_calls = [c for c in calls if "id" in c]
        self.assertEqual(page_calls[0]["id"], "gt.0")
        self.assertEqual(page_calls[1]["id"], f"gt.{rows[99]['id']}")

    def test_empty_table(self):
        db, _ = fake_db([])
        info = b.export_table(db, "waitlist_signups", self.tmp)
        self.assertEqual(info["rows"], 0)
        self.assertEqual(self.read("waitlist_signups"), [])

    def test_rows_added_during_export_are_fine(self):
        rows = [{"id": i} for i in range(1, 51)]
        db, _ = fake_db(rows, counted=40)
        self.assertEqual(b.export_table(db, "job_versions", self.tmp, page_size=10)["rows"], 50)

    def test_truncated_export_fails(self):
        rows = [{"id": i} for i in range(1, 51)]
        db, _ = fake_db(rows, drop_after=30)   # API counts 50, pages stop at 30
        with self.assertRaises(RuntimeError):
            b.export_table(db, "job_versions", self.tmp, page_size=10)

    def test_retries_then_gives_up_on_client_errors(self):
        attempts = []

        def handler(request):
            attempts.append(1)
            return httpx.Response(401, text="bad key")

        db = httpx.Client(base_url="https://x.invalid/rest/v1", transport=httpx.MockTransport(handler))
        with mock.patch.object(b.time, "sleep"), self.assertRaises(RuntimeError):
            b.get(db, "/jobs", {})
        self.assertEqual(len(attempts), 1)   # 401 is not retried


if __name__ == "__main__":
    unittest.main()
