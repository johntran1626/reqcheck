"""backup_restore.py: manifest and file checks, COPY-safe lines. No psql, no DB.

The full load is exercised by the monthly restore drill
(.github/workflows/restore-test.yml) against a real postgres:17.
"""

import gzip
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import backup_export  # noqa: E402
import backup_restore as r  # noqa: E402


def write_backup(folder: Path, rows_by_table: dict) -> dict:
    """A backup folder in backup_export.py's format."""
    m = {"created_at": "test", "tables": {}}
    for table, rows in rows_by_table.items():
        p = folder / f"{table}.ndjson.gz"
        with gzip.open(p, "wt", encoding="utf-8") as f:
            for row in rows:
                f.write(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n")
        m["tables"][table] = {"rows": len(rows), "sha256": backup_export.sha256(p)}
    (folder / "manifest.json").write_text(json.dumps(m))
    return m


class RestoreFilesTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_good_backup_verifies(self):
        write_backup(self.dir, {"companies": [{"id": 1, "name": "A"}], "jobs": []})
        m = r.read_manifest(self.dir)
        r.verify_files(self.dir, m)
        self.assertEqual(list(m["tables"]), ["companies", "jobs"])  # load order kept

    def test_changed_file_fails_sha256(self):
        m = write_backup(self.dir, {"companies": [{"id": 1, "name": "A"}]})
        write_backup(self.dir, {"companies": [{"id": 1, "name": "B"}]})
        (self.dir / "manifest.json").write_text(json.dumps(m))  # old hashes
        with self.assertRaisesRegex(r.RestoreError, "sha256"):
            r.verify_files(self.dir, r.read_manifest(self.dir))

    def test_missing_file_fails(self):
        m = write_backup(self.dir, {"companies": []})
        (self.dir / "companies.ndjson.gz").unlink()
        with self.assertRaisesRegex(r.RestoreError, "missing"):
            r.verify_files(self.dir, m)

    def test_unsafe_table_name_rejected(self):
        (self.dir / "manifest.json").write_text(json.dumps({"tables": {"jobs; drop table x": {}}}))
        with self.assertRaisesRegex(r.RestoreError, "unexpected table name"):
            r.read_manifest(self.dir)

    def test_copy_lines_pass_json_through_verbatim(self):
        # quotes, backslashes, tabs, newlines and non-ASCII all stay escaped JSON
        row = {"id": 1, "description": 'He said "hi"\\n\tC:\\path\nnext line — ü', "result": {"a": [1, None]}}
        write_backup(self.dir, {"job_versions": [row]})
        lines = list(r.copy_lines(self.dir / "job_versions.ndjson.gz"))
        self.assertEqual(len(lines), 1)
        self.assertNotIn("\n", lines[0])
        self.assertEqual(json.loads(lines[0]), row)
        self.assertNotIn("\x01", lines[0])
        self.assertNotIn("\x02", lines[0])

    def test_copy_lines_rejects_non_object_lines(self):
        p = self.dir / "jobs.ndjson.gz"
        with gzip.open(p, "wt", encoding="utf-8") as f:
            f.write('{"id":1}\n[1,2]\n')
        with self.assertRaisesRegex(r.RestoreError, "line 2"):
            list(r.copy_lines(p))

    def test_load_script_disables_triggers_and_resets_identity(self):
        before, after = r.load_script("job_versions")
        self.assertIn("session_replication_role = replica", before)
        self.assertIn("from stdin", before)
        self.assertTrue(after.startswith("\\.\n"))
        self.assertIn("overriding system value", after)
        self.assertIn("pg_get_serial_sequence('public.job_versions', 'id')", after)


if __name__ == "__main__":
    unittest.main()
