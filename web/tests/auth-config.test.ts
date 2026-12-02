import { test } from "node:test";
import assert from "node:assert/strict";
import { isProvider, safeNext, USERNAME_RE } from "../lib/auth-config.ts";

test("safeNext keeps same-site paths only", () => {
  assert.equal(safeNext("/jobs/123?x=1"), "/jobs/123?x=1");
  assert.equal(safeNext("/"), "/");
  for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "evil.com", "", undefined, null, 5, "/" + "a".repeat(400)]) {
    assert.equal(safeNext(bad), "/", String(bad));
  }
});

test("only google and github are accepted providers", () => {
  assert.equal(isProvider("google"), true);
  assert.equal(isProvider("github"), true);
  for (const bad of ["email", "apple", "GitHub", "", null, undefined]) assert.equal(isProvider(bad), false);
});

test("username format matches the database check", () => {
  for (const ok of ["abc", "jane_d", "a1_b2", "x".repeat(20)]) assert.ok(USERNAME_RE.test(ok), ok);
  for (const bad of ["ab", "x".repeat(21), "Has Space", "UPPER", "dash-ed", "émile", ""]) assert.ok(!USERNAME_RE.test(bad), bad);
});
