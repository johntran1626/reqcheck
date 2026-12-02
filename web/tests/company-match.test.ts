// npm test  (node --test, no dependencies)
import { test } from "node:test";
import assert from "node:assert/strict";
import { exactCompany, looksLikeLink, matchCompanies, normName } from "../lib/company-match.ts";

const C = (name: string, slug: string, open_jobs: number) => ({ name, slug, open_jobs });
const list = [
  C("Rogo", "rogo", 100), C("Ramp", "ramp", 183), C("Reddit", "reddit", 149), C("Robinhood", "robinhood", 162),
  C("Scale AI", "scale-ai", 300), C("Runway ML", "runway-ml", 20), C("Mercury", "mercury", 60),
  C("AT&T Labs", "att-labs", 5), C("Pérez Robotics", "perez-robotics", 3),
];
const names = (q: string, n?: number) => matchCompanies(list, q, n).map((c) => c.name);

test("normName", () => {
  assert.equal(normName("  Scále.ai  "), "scale ai");
  assert.equal(normName("AT&T"), "at and t");
  assert.equal(normName("scale-ai"), "scale ai");
});

test("prefix matches rank by open jobs", () => {
  assert.deepEqual(names("r", 4), ["Ramp", "Robinhood", "Reddit", "Rogo"]);
  assert.deepEqual(names("ro"), ["Robinhood", "Rogo", "Pérez Robotics"]);
});

test("exact name wins, case and punctuation ignored", () => {
  assert.equal(names("ROGO")[0], "Rogo");
  assert.equal(names("scale-ai")[0], "Scale AI");
  assert.equal(names("scaleai")[0], "Scale AI");
});

test("word prefix and substring", () => {
  assert.deepEqual(names("ai"), ["Scale AI"]);          // word prefix
  assert.deepEqual(names("way"), ["Runway ML"]);       // substring, 3+ chars
  assert.deepEqual(names("ay"), []);                   // substring under 3 chars: no
  assert.deepEqual(names("perez"), ["Pérez Robotics"]); // accents ignored
});

test("empty and junk", () => {
  assert.deepEqual(names(""), []);
  assert.deepEqual(names("   "), []);
  assert.deepEqual(names("!!!"), []);
  assert.deepEqual(names("zzzz"), []);
});

test("exactCompany", () => {
  assert.equal(exactCompany(list, "rogo")?.slug, "rogo");
  assert.equal(exactCompany(list, "Scale AI")?.slug, "scale-ai");
  assert.equal(exactCompany(list, "scale-ai")?.slug, "scale-ai");
  assert.equal(exactCompany(list, "ro"), null);
});

test("looksLikeLink", () => {
  for (const s of ["https://jobs.lever.co/x/y", "http://a.b", "jobs.lever.co/palantir/abc", "see https://x.co/y", "boards.greenhouse.io/figma"])
    assert.equal(looksLikeLink(s), true, s);
  for (const s of ["Scale AI", "rogo", "Scale.ai", "notion.so", "", "a/b"])
    assert.equal(looksLikeLink(s), false, s);
});
