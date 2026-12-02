import { test } from "node:test";
import assert from "node:assert/strict";
import { describeSearch, fromFilters, hasFilters, jobMeta, parseSearch, searchQuery, shortLocation, suggestName, toFilters } from "../lib/search.ts";

test("saved filters round-trip without the page", () => {
  const s = parseSearch({ q: "backend", exclude: ["Zed", "Acme, Inc"], work: "remote", pay: "1", sort: "oldest", page: "3" });
  const f = toFilters(s);
  assert.deepEqual(f, { q: "backend", exclude: ["Acme, Inc", "Zed"], work: "remote", pay: true, sort: "oldest" });
  assert.equal(searchQuery(fromFilters(f)), "?q=backend&exclude=Acme%2C+Inc&exclude=Zed&work=remote&pay=1&sort=oldest");
});

test("default search and page alone are not saveable", () => {
  assert.equal(hasFilters(parseSearch({})), false);
  assert.equal(hasFilters(parseSearch({ page: "2" })), false);
});

test("unknown stored values drop out", () => {
  assert.deepEqual(toFilters(fromFilters({ work: "moon", nope: "x", pay: false, page: "9" })), {});
});

test("description and suggested name", () => {
  const s = parseSearch({ q: "data", level: "senior", old: "1" });
  assert.deepEqual(describeSearch(s), ["“data”", "Senior", "Open 90+ days"]);
  assert.equal(suggestName(s), "data, Senior, Open 90+ days");
});

test("minimum pay accepts 150000, $150,000 and 150k; junk is dropped", () => {
  for (const v of ["150000", "$150,000", "150k", " 150K "]) assert.equal(parseSearch({ minpay: v }).minPay, 150000);
  for (const v of ["", "0", "abc", "-5", "1e9", "150000; drop"]) assert.equal(parseSearch({ minpay: v }).minPay, null);
  assert.equal(searchQuery(parseSearch({ minpay: "150k" })), "?minpay=150000");
  assert.equal(fromFilters(toFilters(parseSearch({ minpay: "90k" }))).minPay, 90000);
});

test("shortLocation caps multi-location floods and cleans Anywhere in prefixes", () => {
  assert.equal(shortLocation(null), null);
  assert.equal(shortLocation("   "), null);
  assert.equal(shortLocation("New York, NY; Austin, TX; London, UK"), "New York, NY; Austin, TX; London, UK");
  assert.equal(
    shortLocation("New York, NY; Austin, TX; London, UK; Berlin, DE"),
    "New York, NY; Austin, TX; London, UK +1 more location",
  );
  assert.equal(
    shortLocation("Anywhere in, Arizona, United States; Anywhere in, Florida, United States; Anywhere in, Georgia, United States; Anywhere in, Texas, United States; Remote job"),
    "Arizona, United States; Florida, United States; Georgia, United States +2 more locations",
  );
  assert.equal(
    jobMeta({ location: "A; B; C; D; E", work_model: "remote", seniority: "senior" }),
    "A; B; C +2 more locations · Remote · Senior",
  );
  assert.equal(
    shortLocation("Abu Dhabi, UAE; Accra, Ghana; London, UK; San Francisco, CA; Tokyo, Japan", 3, "san francisco"),
    "San Francisco, CA; Abu Dhabi, UAE; Accra, Ghana +2 more locations",
  );
  assert.equal(
    jobMeta({ location: "Austin, TX; Berlin, DE; Chicago, IL; San Francisco, CA", work_model: "hybrid", seniority: null }, "San Francisco CA"),
    "San Francisco, CA; Austin, TX; Berlin, DE +1 more location · Hybrid",
  );
});
