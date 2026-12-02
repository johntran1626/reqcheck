// State of Hiring "Opened vs closed" card: when to show it and how to draw it.
import type { WeekRow } from "./db.ts";

// A trend over fewer weeks says nothing, so the card stays hidden until 4 full weeks exist.
export const MIN_WEEKS = 4;
export const weeklyReady = (weeks: WeekRow[]) => weeks.length >= MIN_WEEKS;

// Bar widths (percent of the widest bar, at least 1 so a non-zero week is visible).
export function barWidth(n: number, max: number): number {
  if (n <= 0 || max <= 0) return 0;
  return Math.max(1, Math.round((100 * n) / max));
}

export const weeklyMax = (weeks: WeekRow[]) => Math.max(0, ...weeks.flatMap((w) => [w.opened, w.closed]));

// "Dec 7 to Dec 13" for a Monday given as YYYY-MM-DD (weeks run Monday to Sunday, UTC).
export function weekLabel(monday: string): string {
  const d = new Date(`${monday}T00:00:00Z`);
  const end = new Date(d.getTime() + 6 * 86_400_000);
  const f = (x: Date, withMonth: boolean) => x.toLocaleDateString("en-US", { month: withMonth ? "short" : undefined, day: "numeric", timeZone: "UTC" });
  return d.getUTCMonth() === end.getUTCMonth() ? `${f(d, true)} to ${f(end, false)}` : `${f(d, true)} to ${f(end, true)}`;
}
