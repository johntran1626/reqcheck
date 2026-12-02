import { test } from "node:test";
import assert from "node:assert/strict";
import { barWidth, weekLabel, weeklyMax, weeklyReady } from "../lib/weekly.ts";

const wk = (o: number, c: number) => ({ week_start: "2026-12-07", opened: o, closed: c, edited: 0 });

test("hidden until four full weeks exist", () => {
  assert.equal(weeklyReady([wk(1, 1), wk(1, 1), wk(1, 1)]), false);
  assert.equal(weeklyReady([wk(1, 1), wk(1, 1), wk(1, 1), wk(1, 1)]), true);
  assert.equal(weeklyReady([]), false);
});

test("bar widths scale to the widest bar and never hide a non-zero week", () => {
  assert.equal(barWidth(50, 100), 50);
  assert.equal(barWidth(100, 100), 100);
  assert.equal(barWidth(0, 100), 0);
  assert.equal(barWidth(1, 100000), 1);
  assert.equal(barWidth(5, 0), 0);
});

test("max looks at both opened and closed", () => {
  assert.equal(weeklyMax([wk(3, 9), wk(7, 2)]), 9);
  assert.equal(weeklyMax([]), 0);
});

test("week label runs Monday to Sunday", () => {
  assert.equal(weekLabel("2026-12-07"), "Dec 7 to 13");
  assert.equal(weekLabel("2026-11-30"), "Nov 30 to Dec 6");
});
