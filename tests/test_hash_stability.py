"""Golden-hash tests: fail if normalization or hashing output changes.

A change here means every existing job would look modified on the next run,
writing a duplicate job_versions row per job (append-only, not reversible by
update) and, once enrichment exists, a Gemini call per job. See the README
"Danger: anything that changes hash output" before touching EXPECTED.

No network, no database.
"""

from __future__ import annotations

import html
import sys
import unittest
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import ats_scraper as s  # noqa: E402


class FakeHttp:
    def __init__(self, payload: Any):
        self.payload = payload

    def get_json(self, url: str, params: dict[str, Any] | None = None) -> Any:
        return self.payload


GREENHOUSE = {
    "jobs": [
        {
            "id": 1001,
            "title": "  Senior  Software Engineer ",
            "absolute_url": "https://boards.greenhouse.io/acme/jobs/1001",
            "first_published": "2026-01-02T03:04:05-05:00",
            "updated_at": "2026-02-03T04:05:06Z",
            "location": {"name": "San Francisco, CA"},
            "departments": [{"name": "Engineering"}, {"name": "Platform"}, {"name": "Engineering"}],
            # Greenhouse sends entity-escaped HTML
            "content": html.escape(
                "<h2>About</h2><p>We build&nbsp;things.​</p>"
                "<ul><li><p>Python</p></li><li>Go</li><li></li></ul>"
                "<script>track()</script><p>Pay: $150k&ndash;$200k</p>"
            ),
        }
    ]
}

LEVER = [
    {
        "id": "abc-123",
        "text": "Account Executive",
        "hostedUrl": "https://jobs.lever.co/acme/abc-123",
        "createdAt": 1767225600000,
        "updatedAt": 1767312000000,
        "workplaceType": "On-Site",
        "categories": {
            "commitment": "Full-time",
            "department": "Sales",
            "team": "Enterprise",
            "location": "New York",
            "allLocations": ["New York", "Boston", "New York"],
        },
        "salaryRange": {"currency": "USD", "min": 120000, "max": 160000, "interval": "per-year-salary"},
        "description": "<div>Sell <b>great</b> software.</div>",
        "lists": [{"text": "Requirements", "content": "<li>3+ years</li><li>Grit</li>"}],
        "additional": "<p>Equal opportunity employer.</p>",
    }
]

ASHBY = {
    "jobs": [
        {
            "id": "f00d-0001",
            "title": "Data Scientist",
            "isListed": True,
            "jobUrl": "https://jobs.ashbyhq.com/acme/f00d-0001",
            "publishedAt": "2026-03-01T00:00:00.000Z",
            "updatedAt": "2026-03-05T12:00:00.000Z",
            "location": "Remote - US",
            "secondaryLocations": [{"location": "Remote - US"}, {"location": "Toronto"}],
            "department": "Data",
            "team": None,
            "employmentType": "FullTime",
            "workplaceType": None,
            "isRemote": True,
            "compensation": {"compensationTierSummary": "$140K – $180K"},
            "descriptionHtml": "<p>Model\r\n   things.</p><br/><p></p><p>Ship them.</p>",
        },
        {"id": "f00d-0002", "title": "Hidden", "isListed": False, "descriptionPlain": "x"},
    ]
}

# (provider, ats_job_id) -> (content_hash, fingerprint) produced by HASH_SCHEMA_VERSION 1.
EXPECTED = {
    ("greenhouse", "1001"): (
        "aa16576ce418dad69036e4f66c784b0ea450f0c9ad541066ac739d0f1beaab1e",
        "334d0af41910d9c58e5d27c6533e35b931c9f726a7b2cd9030c02c95192a6eb6",
    ),
    ("lever", "abc-123"): (
        "36664663fbeb2a57abff6cc79f57388b4bbdbf1733b19d4fd2d0995362c882ff",
        "1f3187e498ec8317920227bdd95b6cd655b1dbc7c5adc0bc8abb20290b87f188",
    ),
    ("ashby", "f00d-0001"): (
        "70f8e6440c2c9e9804268941e963600e4623e011a822e5da58c7f3aa55d63185",
        "ce4a4cbd86c62bdc1022ae2c12a401d026ff3ba42ba11405c25da323467b97d8",
    ),
}


def snapshot(provider: str, payload: Any) -> s.BoardSnapshot:
    return s.FETCHERS[provider](FakeHttp(payload), "acme")


class HashStability(unittest.TestCase):
    def test_schema_version_unchanged(self) -> None:
        self.assertEqual(s.HASH_SCHEMA_VERSION, 1,
                         "HASH_SCHEMA_VERSION changed: ship the hash migration (see the README) and update EXPECTED")

    def test_golden_hashes(self) -> None:
        for provider, payload in (("greenhouse", GREENHOUSE), ("lever", LEVER), ("ashby", ASHBY)):
            snap = snapshot(provider, payload)
            for job in snap.jobs:
                with self.subTest(provider=provider, job=job.ats_job_id):
                    self.assertEqual((job.content_hash, job.fingerprint),
                                     EXPECTED[(provider, job.ats_job_id)])

    def test_ashby_unlisted_excluded(self) -> None:
        ids = [j.ats_job_id for j in snapshot("ashby", ASHBY).jobs]
        self.assertEqual(ids, ["f00d-0001"])

    def test_volatile_fields_do_not_affect_hash(self) -> None:
        base = snapshot("greenhouse", GREENHOUSE).jobs[0]
        bumped = {"jobs": [dict(GREENHOUSE["jobs"][0],
                                absolute_url="https://example.com/other",
                                first_published="2027-01-01T00:00:00Z",
                                updated_at="2027-01-02T00:00:00Z")]}
        self.assertEqual(snapshot("greenhouse", bumped).jobs[0].content_hash, base.content_hash)

    def test_formatting_noise_does_not_affect_hash(self) -> None:
        base = snapshot("ashby", ASHBY).jobs[0]
        noisy_job = dict(ASHBY["jobs"][0],
                         descriptionHtml="<div><p>Model\n\t things. </p></div>\n\n\n<p>  Ship them.  </p><p></p>")
        noisy = snapshot("ashby", {"jobs": [noisy_job]}).jobs[0]
        self.assertEqual(noisy.description, base.description)
        self.assertEqual(noisy.content_hash, base.content_hash)

    def test_real_content_change_changes_hash(self) -> None:
        base = snapshot("lever", LEVER).jobs[0]
        changed = [dict(LEVER[0], salaryRange={"currency": "USD", "min": 130000, "max": 160000,
                                               "interval": "per-year-salary"})]
        self.assertNotEqual(snapshot("lever", changed).jobs[0].content_hash, base.content_hash)


if __name__ == "__main__":
    unittest.main()
