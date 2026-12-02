// npm test  (node --test, no dependencies)
import { test } from "node:test";
import assert from "node:assert/strict";
import { changeCount, factKind, jobEvents, shortHistory, type HistoryEvent } from "../lib/history.ts";
import type { Job } from "../lib/db.ts";

const job = (over: Partial<Job> = {}): Job => ({
  job_id: 1, title: "Backend Engineer", company: { slug: "acme", name: "Acme", ats_provider: "greenhouse" },
  location: "Remote, US", department: null, employment_type: "FullTime", url: null,
  is_open: true, posted_at: "2026-09-22T00:00:00Z", first_seen_at: "2026-09-22T13:00:00Z", closed_at: null,
  is_initial_load: false, posting_age_days: 70, facts: [], change_facts: [],
  counts: { versions: 2, reopened: 0, publish_date_bumped: 0, postings_in_lineage: 1, prior_closed_postings: 0,
    last_prior_closed_at: null, duplicate_open_postings: 0, lineage_started_at: null, lineage_age_days: null },
  pay: { has_pay: true, ats_text: null, currency: "USD", period: "year", min_annual: 170000, max_annual: 205000 },
  is_enriched: true, seniority: null, work_model: null, years_experience: null, visa_sponsorship: null, has_equity: null,
  history: [
    { version: 1, captured_at: "2026-09-22T13:00:00Z", title: "Backend Engineer", location: "Remote, US", department: null,
      employment_type: null, workplace_type: null, compensation: null, description_chars: 4000, changed: null },
    { version: 2, captured_at: "2026-10-30T13:00:00Z", title: "Backend Engineer", location: "Remote, US", department: null,
      employment_type: null, workplace_type: null, compensation: null, description_chars: 4000, changed: ["compensation"],
      facts: ["pay_lowered"],
      fact_details: { pay: { from: { min: 185000, max: 220000, currency: "USD", period: "year" },
        to: { min: 170000, max: 205000, currency: "USD", period: "year" }, text_unchanged: false } } },
  ],
  lineage: [],
  ...over,
});

test("posted, then a pay cut with before / after and a down marker", () => {
  const ev = jobEvents(job());
  assert.deepEqual(ev.map((e) => [e.kind, e.title]), [["post", "Posted"], ["down", "Pay range lowered"]]);
  assert.equal(ev[1].before, "$185K–$220K/yr");
  assert.equal(ev[1].after, "$170K–$205K/yr");
  assert.equal(ev[1].dir, "down");
  assert.equal(changeCount(ev), 1);
});

test("closed and reposted postings are dated in order", () => {
  const ev = jobEvents(job({
    is_open: false, closed_at: "2026-11-14T00:00:00Z",
    counts: { ...job().counts, prior_closed_postings: 1, last_prior_closed_at: "2026-09-01T00:00:00Z" },
  }));
  assert.deepEqual(ev.map((e) => e.kind), ["close", "repost", "down", "close"]);
  assert.equal(ev[3].after, "Taken off the job board after 70 days.");
});

test("a board publish date well before our first look is the posted date", () => {
  const ev = jobEvents(job({ posted_at: "2026-08-01T00:00:00Z" }));
  assert.equal(ev[0].date, "2026-08-01T00:00:00Z");
  assert.match(ev[0].detail ?? "", /first seen by ReqCheck Sep 22, 2026/);
});

test("already open when tracking started says so, never 'posted'", () => {
  const ev = jobEvents(job({ is_initial_load: true }));
  assert.equal(ev[0].title, "First seen");
});

test("pay text that did not change gets no before / after", () => {
  const j = job();
  j.history[1].fact_details!.pay!.text_unchanged = true;
  const ev = jobEvents(j);
  assert.equal(ev[1].before, null);
  assert.equal(ev[1].detail, null);
});

test("shortHistory keeps the most recent events, dropping description edits first", () => {
  const e = (kind: HistoryEvent["kind"], fact: string | null, d: number): HistoryEvent =>
    ({ kind, title: "x", detail: null, date: new Date(d * 86_400_000).toISOString(), before: null, after: null, dir: null, fact });
  const list = [e("post", null, 1), e("edit", "description_edited", 2), e("edit", "title_changed", 3),
    e("edit", "description_edited", 4), e("up", "pay_raised", 5), e("edit", "location_changed", 6), e("close", null, 7)];
  assert.deepEqual(shortHistory(list, 4), [list[2], list[4], list[5], list[6]]);
  assert.deepEqual(shortHistory(list.slice(0, 3), 4), list.slice(0, 3));
});

test("each kind of edit gets its own marker", () => {
  assert.equal(factKind("title_changed"), "title");
  assert.equal(factKind("seniority_raised"), "level");
  assert.equal(factKind("location_changed"), "place");
  assert.equal(factKind("workplace_type_changed"), "remote");
  assert.equal(factKind("department_changed"), "team");
  assert.equal(factKind("employment_type_changed"), "type");
  assert.equal(factKind("description_edited"), "desc");
  assert.equal(factKind("years_raised"), "years");
  assert.equal(factKind("pay_lowered"), "down");
  assert.equal(factKind("pay_added"), "padd");
  assert.equal(factKind("pay_changed"), "pay");
  assert.equal(factKind("compensation"), "pay");
  assert.equal(factKind("something_new"), "edit");
});
