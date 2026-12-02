// npm test  (node --test, no dependencies)
import { test } from "node:test";
import assert from "node:assert/strict";
import { companyShareText, jobShareText, shareMeta } from "../lib/share.ts";

const job = (over: Record<string, unknown> = {}) => ({
  title: "Recruiter",
  company: { name: "Rogo" },
  is_open: true,
  posted_at: "2026-07-10T00:00:00Z",
  closed_at: null,
  posting_age_days: 142.6,
  context: { pct_open_longer_than: 81 },
  counts: { versions: 3, prior_closed_postings: 2 },
  pay: { min_annual: 180000, max_annual: 220000, currency: "USD" },
  ...over,
});

test("open job: age, comparison, pay, edits, earlier postings, source", () => {
  assert.equal(
    jobShareText(job()),
    "Open 142 days (since Jul 10, 2026), longer than 81% of open postings we track. Pay $180K–$220K/yr. " +
      "Edited 2 times. 2 earlier postings of this role closed. Source: Rogo's public job board.",
  );
});

test("open job: small or missing comparison is left out; 100% says 'any other'", () => {
  assert.match(jobShareText(job({ context: { pct_open_longer_than: 5 } })), /^Open 142 days \(since Jul 10, 2026\)\. /);
  assert.match(jobShareText(job({ context: null })), /^Open 142 days \(since Jul 10, 2026\)\. /);
  assert.match(jobShareText(job({ context: { pct_open_longer_than: 100 } })), /longer than any other open postings/);
});

test("new, unknown-age and closed jobs; no pay, no edits, singulars", () => {
  const bare = { counts: { versions: 1, prior_closed_postings: 0 }, pay: { min_annual: null, max_annual: null, currency: null } };
  assert.equal(jobShareText(job({ ...bare, posting_age_days: 0.3 })), "Posted Jul 10, 2026. Source: Rogo's public job board.");
  assert.equal(jobShareText(job({ ...bare, posting_age_days: null })), "Open. Source: Rogo's public job board.");
  assert.equal(
    jobShareText(job({ ...bare, is_open: false, closed_at: "2026-11-01T00:00:00Z", posting_age_days: 1 })),
    "Closed Nov 1, 2026 after 1 day. Source: Rogo's public job board.",
  );
  assert.match(jobShareText(job({ counts: { versions: 2, prior_closed_postings: 1 } })), /Edited 1 time\. 1 earlier posting of this role closed\./);
});

test("never uses verdict words", () => {
  const all = [jobShareText(job()), companyShareText({ name: "Acme", stats: null })].join(" ").toLowerCase();
  for (const w of ["ghost", "fake", "scam", "real"]) assert.ok(!all.includes(w), w);
});

test("company text", () => {
  const stats = { open_jobs: 312, median_open_age_days: 40.6, pct_open_with_pay: 87.2, median_usd_annual_pay_midpoint: 360000 };
  assert.equal(
    companyShareText({ name: "Anthropic", stats }),
    "312 open postings at Anthropic. Median open 41 days. 87% list pay (median $360K/yr). Checked daily from the company's public job board.",
  );
  assert.equal(
    companyShareText({ name: "Acme", stats: { ...stats, open_jobs: 1, median_open_age_days: null, pct_open_with_pay: null, median_usd_annual_pay_midpoint: null } }),
    "1 open posting at Acme. Checked daily from the company's public job board.",
  );
  assert.equal(companyShareText({ name: "Acme", stats: null }), "Every job posting on Acme's career board, checked daily.");
});

test("shareMeta: large card, page url, site name", () => {
  const m = shareMeta("T", "D", "/jobs/1");
  const tw = m.twitter as { card: string; images: { url: string }[] };
  assert.equal(tw.card, "summary_large_image");
  assert.match(tw.images[0].url, /^\/og-card\.png\?v=\d+$/);
  assert.deepEqual((m.openGraph as { images: unknown[] }).images, tw.images);
  assert.equal((m.openGraph as { url: string }).url, "/jobs/1");
  assert.equal((m.openGraph as { siteName: string }).siteName, "ReqCheck");
});
