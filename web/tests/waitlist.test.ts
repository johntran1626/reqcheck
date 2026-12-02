// npm test  (node --test, no dependencies)
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseWaitlist, PLAN_CHOICES, ROLE_CHOICES } from "../lib/waitlist.ts";

function form(fields: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}

const good = { email: "  Jane@Example.COM ", plan: "pro", role: "agency_recruiter" };

test("valid minimal signup is normalized", () => {
  const r = parseWaitlist(form(good));
  assert.deepEqual(r, {
    ok: true,
    value: { email: "jane@example.com", name: null, company: null, role: "agency_recruiter", plan: "pro", useCase: null },
  });
});

test("optional fields are trimmed, collapsed and capped", () => {
  const r = parseWaitlist(form({ ...good, name: "  Jane \n  Doe ", company: "x".repeat(300), use_case: "  line 1\nline 2  " }));
  assert.ok(r.ok);
  assert.equal(r.value.name, "Jane Doe");
  assert.equal(r.value.company?.length, 200);
  assert.equal(r.value.useCase, "line 1\nline 2");
});

test("bad emails are rejected", () => {
  for (const email of ["", "jane", "jane@", "jane@example", "a b@example.com", `${"a".repeat(250)}@x.io`]) {
    assert.equal(parseWaitlist(form({ ...good, email })).ok, false, email);
  }
});

test("plan and role must be one of the listed choices", () => {
  assert.equal(parseWaitlist(form({ ...good, plan: "enterprise" })).ok, false);
  assert.equal(parseWaitlist(form({ ...good, plan: "" })).ok, false);
  assert.equal(parseWaitlist(form({ ...good, role: "ceo" })).ok, false);
  for (const p of PLAN_CHOICES) assert.ok(parseWaitlist(form({ ...good, plan: p.id })).ok, p.id);
  for (const r of ROLE_CHOICES) assert.ok(parseWaitlist(form({ ...good, role: r.id })).ok, r.id);
});

test("stored values fit the database column limits", () => {
  for (const p of PLAN_CHOICES) assert.ok(p.id.length <= 50);
  for (const r of ROLE_CHOICES) assert.ok(r.id.length <= 200);
});
