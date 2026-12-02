import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanUsername, suggestUsername } from "../lib/username.ts";

test("cleanUsername squeezes names into the allowed alphabet", () => {
  assert.equal(cleanUsername("Jane Doe"), "janedoe");
  assert.equal(cleanUsername("Émile_Zola-99"), "emile_zola99");
  assert.equal(cleanUsername("a".repeat(30)), "a".repeat(20));
  assert.equal(cleanUsername("Jo"), "");      // too short
  assert.equal(cleanUsername("张伟"), "");     // nothing usable left
});

test("GitHub: login name first", () => {
  assert.equal(suggestUsername("github", { user_name: "octocat99", name: "Jane Doe" }, "x@y.com"), "octocat99");
});

test("Google: email name first, then display name", () => {
  assert.equal(suggestUsername("google", { full_name: "Bob Smith" }, "bobsmith124@gmail.com"), "bobsmith124");
  assert.equal(suggestUsername("google", { full_name: "Bob Smith" }, "bob.smith+jobs@gmail.com"), "bobsmith");
  assert.equal(suggestUsername("google", { full_name: "Jane Doe" }, "j@gmail.com"), "janedoe"); // handle too short
  assert.equal(suggestUsername("google", {}, "qwertz77@gmail.com"), "qwertz77");
});

test("nothing usable gives an empty suggestion", () => {
  assert.equal(suggestUsername("google", undefined, null), "");
});
