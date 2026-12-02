import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanCode, cleanEmail, emailLoginMessage } from "../lib/email-login.ts";
import { isLoginMethod, isProvider } from "../lib/auth-config.ts";

test("cleanEmail trims, lowercases and rejects non-addresses", () => {
  assert.equal(cleanEmail("  Bob.Smith+jobs@Example.COM "), "bob.smith+jobs@example.com");
  for (const bad of ["", "bob", "bob@", "@x.com", "bob@localhost", "a b@x.com", "bob@x .com", null, 5, "a@" + "x".repeat(260) + ".com"]) {
    assert.equal(cleanEmail(bad), null, String(bad));
  }
});

test("cleanCode keeps 6-10 digits, tolerating pasted spaces and dashes", () => {
  assert.equal(cleanCode("123456"), "123456");
  assert.equal(cleanCode(" 123 456 "), "123456");
  assert.equal(cleanCode("123-456"), "123456");
  assert.equal(cleanCode("1234567890"), "1234567890");
  for (const bad of ["", "12345", "12345a", "12345678901", "abcdef", null, 123456]) assert.equal(cleanCode(bad), null, String(bad));
});

test("Supabase errors become plain sentences, never raw server text", () => {
  assert.match(emailLoginMessage("otp_expired"), /wrong or has expired/);
  assert.match(emailLoginMessage("over_email_send_rate_limit"), /wait a minute/);
  assert.match(emailLoginMessage("captcha_failed"), /bot check/);
  assert.match(emailLoginMessage("email_address_not_authorized"), /Google or GitHub/);
  assert.match(emailLoginMessage("something_new", 429), /Too many tries/);
  assert.equal(emailLoginMessage(undefined), "Something went wrong. Please try again.");
});

test("email is a login method but not an OAuth provider", () => {
  assert.equal(isLoginMethod("email"), true);
  assert.equal(isLoginMethod("google"), true);
  assert.equal(isProvider("email"), false);
  for (const bad of ["phone", "Email", "", null]) assert.equal(isLoginMethod(bad), false);
});
