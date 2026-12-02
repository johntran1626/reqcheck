import unittest
from typing import Any

import ats_scraper as s
from tests.test_hash_stability import FakeHttp

GEM = [{
    "id": "abc", "title": "Engineer", "content": "<p>Build things.</p><p>Pay $100,000-$120,000.</p>",
    "location": {"name": "San Francisco, United States"}, "location_type": "hybrid",
    "offices": [{"location": {"name": "San Francisco, United States"}}],
    "departments": [{"name": "Engineering"}], "employment_type": "full_time",
    "absolute_url": "https://jobs.gem.com/acme/abc", "first_published_at": "2026-03-05T00:36:12.573Z",
    "updated_at": "2026-03-30T22:20:48.131Z",
}]
WORKABLE = {"name": "Acme", "jobs": [{
    "shortcode": "81B46579FE", "title": "ML Engineer", "description": "<p>Do ML.</p>",
    "employment_type": "Full-time", "telecommuting": True, "department": "Open Source",
    "url": "https://apply.workable.com/j/81B46579FE", "published_on": "2026-05-29",
    "locations": [{"city": "Paris", "region": "Ile-de-France", "country": "France", "hidden": False}],
}]}
RECRUITEE = {"offers": [{
    "id": 4242, "status": "published", "title": "Backend Engineer",
    "description": "<p>Build APIs.</p>", "requirements": "<ul><li>Python</li></ul>",
    "location": "Amsterdam, Netherlands", "remote": False, "hybrid": True, "on_site": False,
    "department": "Engineering", "employment_type_code": "fulltime",
    "careers_url": "https://acme.recruitee.com/o/backend-engineer",
    "published_at": "2026-11-01 09:00:00 UTC", "updated_at": "2026-12-01 10:00:00 UTC",
    "salary": {"min": "60000", "max": "80000", "period": "year", "currency": "EUR"},
}, {"id": 1, "status": "draft", "title": "Hidden"}]}


def snap(provider: str, payload: Any) -> s.BoardSnapshot:
    return s.FETCHERS[provider](FakeHttp(payload), "acme")


class GemWorkable(unittest.TestCase):
    def test_gem_fields(self) -> None:
        j = snap("gem", GEM).jobs[0]
        self.assertEqual((j.ats_job_id, j.title, j.location, j.department, j.workplace_type),
                         ("abc", "Engineer", "San Francisco, United States", "Engineering", "hybrid"))
        self.assertIn("$100,000", j.description)

    def test_workable_fields(self) -> None:
        sn = snap("workable", WORKABLE)
        j = sn.jobs[0]
        self.assertEqual((j.ats_job_id, j.location, j.workplace_type, j.department),
                         ("81B46579FE", "Paris, Ile-de-France, France", "remote", "Open Source"))
        self.assertEqual(sn.seen_ids, ["81B46579FE"])

    def test_recruitee_fields(self) -> None:
        sn = snap("recruitee", RECRUITEE)
        self.assertEqual(len(sn.jobs), 1)
        self.assertEqual(sn.seen_ids, ["4242"])
        j = sn.jobs[0]
        self.assertEqual((j.ats_job_id, j.title, j.location, j.department, j.workplace_type, j.employment_type),
                         ("4242", "Backend Engineer", "Amsterdam, Netherlands", "Engineering", "hybrid", "fulltime"))
        self.assertIn("Build APIs.", j.description)
        self.assertIn("Python", j.description)
        self.assertEqual(j.compensation, "EUR 60000-80000 year")

    def test_hash_stable_and_content_sensitive(self) -> None:
        for p, d in (("gem", GEM), ("workable", WORKABLE)):
            self.assertEqual(snap(p, d).jobs[0].content_hash, snap(p, d).jobs[0].content_hash)
        edited = [dict(GEM[0], content="<p>Build other things.</p>")]
        self.assertNotEqual(snap("gem", edited).jobs[0].content_hash, snap("gem", GEM).jobs[0].content_hash)

    def test_bad_shape_is_parse_error(self) -> None:
        with self.assertRaises(s.FetchError):
            snap("gem", {"jobs": []})
        with self.assertRaises(s.FetchError):
            snap("workable", [])
        with self.assertRaises(s.FetchError):
            snap("recruitee", [])


if __name__ == "__main__":
    unittest.main()
