import test from "node:test";
import assert from "node:assert/strict";
import { coreTitle, shortWhere } from "../lib/format.ts";

test("coreTitle keeps the role, drops pay/location extras", () => {
  assert.equal(coreTitle("Head of Funnels at AIOS — Remote, $200k-$400k/yr + up to 0.3%", "AIOS"), "Head of Funnels");
  assert.equal(coreTitle("Senior Engineer | Berlin"), "Senior Engineer");
  assert.equal(coreTitle("Data Scientist (Remote)"), "Data Scientist");
  assert.equal(coreTitle("Full-Stack Engineer - Payments"), "Full-Stack Engineer");
  assert.equal(coreTitle("Front-End Developer"), "Front-End Developer");
});
test("shortWhere", () => {
  assert.equal(shortWhere("US; Berlin; Brazil; Canada; Israel"), "US; Berlin +3 more");
  assert.equal(shortWhere("US; UK; Remote"), "US; UK; Remote");
  assert.equal(shortWhere(null), "");
});
