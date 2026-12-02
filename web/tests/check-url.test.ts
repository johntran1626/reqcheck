// npm test  (node --test, no dependencies)
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseJobLink } from "../lib/check-url.ts";

const U = "0f9b8f2e-1c2d-4e5f-8a9b-0c1d2e3f4a5b";

const cases: [string, ReturnType<typeof parseJobLink>][] = [
  // Greenhouse
  ["https://boards.greenhouse.io/stripe/jobs/7123456", { kind: "posting", provider: "greenhouse", token: "stripe", jobId: "7123456" }],
  ["https://job-boards.greenhouse.io/anthropic/jobs/4020305008?gh_src=abc", { kind: "posting", provider: "greenhouse", token: "anthropic", jobId: "4020305008" }],
  ["job-boards.eu.greenhouse.io/acme/jobs/123", { kind: "posting", provider: "greenhouse", token: "acme", jobId: "123" }],
  ["https://boards.greenhouse.io/embed/job_app?for=figma&token=5551234", { kind: "posting", provider: "greenhouse", token: "figma", jobId: "5551234" }],
  ["https://boards.greenhouse.io/figma?gh_jid=5551234", { kind: "posting", provider: "greenhouse", token: "figma", jobId: "5551234" }],
  ["https://boards.greenhouse.io/figma", { kind: "board", provider: "greenhouse", token: "figma" }],
  ["https://stripe.com/jobs/listing/backend-engineer/7123456?gh_jid=7123456", { kind: "posting", provider: "greenhouse", token: null, jobId: "7123456" }],
  // Lever
  [`https://jobs.lever.co/palantir/${U}`, { kind: "posting", provider: "lever", token: "palantir", jobId: U }],
  [`https://jobs.lever.co/palantir/${U.toUpperCase()}/apply`, { kind: "posting", provider: "lever", token: "palantir", jobId: U }],
  [`https://jobs.eu.lever.co/acme/${U}`, { kind: "posting", provider: "lever", token: "acme", jobId: U }],
  ["https://jobs.lever.co/palantir", { kind: "board", provider: "lever", token: "palantir" }],
  // Ashby
  [`https://jobs.ashbyhq.com/openai/${U}`, { kind: "posting", provider: "ashby", token: "openai", jobId: U }],
  [`https://jobs.ashbyhq.com/openai/${U}/application?utm_source=x`, { kind: "posting", provider: "ashby", token: "openai", jobId: U }],
  [`https://jobs.ashbyhq.com/Some%20Co/${U}`, { kind: "posting", provider: "ashby", token: null, jobId: U }],
  [`https://www.notion.so/careers?ashby_jid=${U}`, { kind: "posting", provider: "ashby", token: null, jobId: U }],
  ["https://jobs.ashbyhq.com/openai", { kind: "board", provider: "ashby", token: "openai" }],
  // Text around the link
  [`have you seen this? https://jobs.lever.co/palantir/${U} looks old`, { kind: "posting", provider: "lever", token: "palantir", jobId: U }],
  // Never accepted
  ["https://www.linkedin.com/jobs/view/3912345678/", { kind: "blocked", site: "LinkedIn" }],
  ["linkedin.com/jobs/view/1", { kind: "blocked", site: "LinkedIn" }],
  ["https://lnkd.in/abc", { kind: "blocked", site: "LinkedIn" }],
  ["https://www.indeed.com/viewjob?jk=abc123", { kind: "blocked", site: "Indeed" }],
  ["https://uk.indeed.co.uk/viewjob?jk=abc", { kind: "blocked", site: "Indeed" }],
  // Not a job board we read
  ["https://careers.example.com/jobs/123", { kind: "unsupported" }],
  ["https://boards.greenhouse.io/", { kind: "unsupported" }],
  ["https://jobs.lever.co/palantir/not-a-uuid", { kind: "board", provider: "lever", token: "palantir" }],
  ["https://evil.com/?gh_jid=abc", { kind: "unsupported" }],
  ["https://boards.greenhouse.io.evil.com/stripe/jobs/1", { kind: "unsupported" }],
  // Not links
  ["", { kind: "empty" }],
  ["   ", { kind: "empty" }],
  ["senior engineer at stripe", { kind: "invalid" }],
  ["localhost", { kind: "invalid" }],
  ["javascript:alert(1)", { kind: "invalid" }],
  ["ftp://boards.greenhouse.io/stripe/jobs/1", { kind: "invalid" }],
];

for (const [input, want] of cases) {
  test(input || "(empty)", () => assert.deepEqual(parseJobLink(input), want));
}

test("null / undefined", () => {
  assert.deepEqual(parseJobLink(null), { kind: "empty" });
  assert.deepEqual(parseJobLink(undefined), { kind: "empty" });
});

test("very long input is cut, not thrown", () => {
  assert.equal(parseJobLink("https://x.com/" + "a".repeat(10_000)).kind, "unsupported");
});
