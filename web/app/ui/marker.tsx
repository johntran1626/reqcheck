// Change marker: the bare symbol (no square), then plain ink text beside it.
import type { ReactNode } from "react";
import type { EventKind } from "@/lib/history";

// Every kind of edit has its own icon. Colors are kept far apart:
// pay green (a cut orange), wording edits blue, where/how/who edits violet,
// posted yellow, closed/old grey, reposted dark.
const BLUE = "#1C7ED6", VIOLET = "#7048E8", GREEN = "#2F9E44";
const LABELS: Record<EventKind, string> = {
  post: "Posted",
  down: "Pay down",
  up: "Pay up",
  padd: "Pay added",
  close: "Closed",
  old: "Open a long time",
  repost: "Reposted",
  edit: "Edited",
  title: "Title changed",
  level: "Level changed",
  desc: "Description edited",
  years: "Years asked changed",
  pay: "Pay adjusted",
  place: "Location changed",
  remote: "Remote/onsite changed",
  team: "Team changed",
  type: "Employment type changed",
};

export const markerLabel = (kind: EventKind) => LABELS[kind];

// The symbols (landing card look).
// (option B per kind, except pin and coin which keep their first look).
const RED = "#E03131", GREY = "#8C8B84";
const ORG = "#E8590C", LBLUE = "#74B3EC", DBLUE = "#0F5FA8";
type Shape = { d: string; fill?: string; stroke?: string; sw?: number; t?: string };
const circ = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const f = (d: string, fill: string): Shape => ({ d, fill });
const l = (d: string, stroke: string, sw = 1.9, t?: string): Shape => ({ d, stroke, sw, t });
const PIN = "M12 22s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z";
const LOOP = "M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3";
const BARE: Record<EventKind, Shape[]> = {
  post: [l("M12 3.5v17M3.5 12h17", "#F59F00", 3.4)],
  down: [], up: [], padd: [], pay: [], // pay kinds are drawn by PaySymbol below
  close: [f(circ(12, 12, 10), GREY), l("M8.5 8.5l7 7M15.5 8.5l-7 7", "#fff", 2.4)],
  old: [f(circ(12, 12, 10), GREY), l("M12 6.5V12l3.5 2", "#fff", 2.2)],
  repost: [l(LOOP, "currentColor", 2.6)],
  edit: [f("M3 21l1.2-5L16 4.2 19.8 8 8 19.8z", BLUE), f("M17.4 2.8a1.4 1.4 0 0 1 2 0l1.8 1.8a1.4 1.4 0 0 1 0 2L19.6 8.2 15.8 4.4z", LBLUE)],
  title: [f("M3 4h18v5h-2V6.5h-5.5v11H16V20H8v-2.5h2.5v-11H5V9H3z", BLUE)],
  level: [f("M3 21v-5h5v-5h5V6h8v15z", BLUE)],
  desc: [f("M8 1.5h12a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V3.5a2 2 0 0 1 2-2z", LBLUE), f("M4 5.5h12a2 2 0 0 1 2 2V21a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7.5a2 2 0 0 1 2-2z", BLUE), l("M5.5 11h9M5.5 14.5h9M5.5 18h5", "#fff", 1.8)],
  years: [f("M3 5h18v16H3z", BLUE), f("M3 5h18v5H3z", DBLUE), l("M8 2.5v4M16 2.5v4", BLUE, 2.2), l("M7.5 15l3 3 6-6", "#fff", 2)],
  place: [f(PIN, RED), f(circ(12, 10, 2.6), "#fff")],
  remote: [f("M12 2.5l10 8.5h-3V21H5V11H2z", VIOLET), f("M10 21v-5.5h4V21z", "#fff")],
  team: [l("M12 7.5v4M12 11.5H6v3M12 11.5h6v3", VIOLET, 2), f(circ(12, 5, 3), VIOLET), f(circ(6, 18, 3), VIOLET), f(circ(18, 18, 3), VIOLET)],
  type: [f("M2.5 8h19v12.5h-19z", VIOLET), l("M8.5 8V5h7v3", VIOLET, 2.2), l("M2.5 13.2h19", "#fff", 1.6), f("M10.5 12h3v2.4h-3z", "#fff")],
};
// Pay: a coin with a $, then a small compass triangle (or a plus) to its right, centered on the coin
// and not touching it (5-unit gap). Grey = added, blue = adjusted (both triangles), green = up, orange = down.
// The same drawing is rendered to web/public/email/mk-*.png for the alert emails (scripts/make_pay_pngs.py).
// Neutral grey (added) reads on both the light and dark page; blue (adjusted) carries both triangles so it
// cannot be mistaken for a raise or a cut when a range moves both ways.
const PAY_COLOR = { padd: "#868E96", up: GREEN, down: ORG, pay: "#1C7ED6" } as const;
const DOLLAR = "M12 6v12M15.5 9.5c0-1.4-1.6-2.4-3.5-2.4s-3.5 1-3.5 2.4 1.6 2.1 3.5 2.4 3.5 1 3.5 2.4-1.6 2.4-3.5 2.4-3.5-1-3.5-2.4";
const COMPASS_UP = "M36 9.5L40.5 19L36 16.2L31.5 19Z", COMPASS_DOWN = "M36 18.5L31.5 9L36 11.8L40.5 9Z";
const ADJ_UP = "M36 3.5L40.5 12L36 9.6L31.5 12Z", ADJ_DOWN = "M36 24.5L31.5 16L36 18.4L40.5 16Z";
export const isPayKind = (k: EventKind) => k === "up" || k === "down" || k === "padd" || k === "pay";
function PaySymbol({ kind, size }: { kind: "up" | "down" | "padd" | "pay"; size: number }) {
  const c = PAY_COLOR[kind];
  return (
    <span className="mk" style={{ width: Math.round((size * 42) / 28), height: size }} aria-hidden="true">
      <svg width={Math.round((size * 42) / 28)} height={size} viewBox="0 0 42 28">
        <circle cx="13" cy="14" r="12" fill={c} />
        <path d={DOLLAR} transform="translate(-1.4 -0.4) scale(1.2)" fill="none" stroke="#111" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        {kind === "padd" && <path d="M36 10v8M32 14h8" stroke={c} strokeWidth="3" strokeLinecap="round" />}
        {kind === "pay" && (<>
          <path d={ADJ_UP} fill={c} stroke={c} strokeWidth="1.2" strokeLinejoin="round" />
          <path d={ADJ_DOWN} fill={c} stroke={c} strokeWidth="1.2" strokeLinejoin="round" />
        </>)}
        {kind === "up" && <path d={COMPASS_UP} fill={c} stroke={c} strokeWidth="1.2" strokeLinejoin="round" />}
        {kind === "down" && <path d={COMPASS_DOWN} fill={c} stroke={c} strokeWidth="1.2" strokeLinejoin="round" />}
      </svg>
    </span>
  );
}

function Bare({ kind, size }: { kind: EventKind; size: number }) {
  if (kind === "up" || kind === "down" || kind === "padd" || kind === "pay") return <PaySymbol kind={kind} size={size} />;
  return (
    <span className="mk" style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 24 24">
        {BARE[kind].map((s, i) => (
          <path key={i} d={s.d} fill={s.fill ?? "none"} stroke={s.stroke ?? "none"} strokeWidth={s.sw} strokeLinecap="round" strokeLinejoin="round" transform={s.t} />
        ))}
      </svg>
    </span>
  );
}

// Decorative: the text next to it always says what happened. One look everywhere
// (landing card, job rows, job history, dashboard, bell): the bare symbols above.
export function Marker({ kind, size = 20 }: { kind: EventKind; size?: number }) {
  return <Bare kind={kind} size={size} />;
}

// Marker + label, e.g. in job rows: [▼] Pay cut Oct 30
export function Tag({ kind, children }: { kind: EventKind; children: ReactNode }) {
  return <span className="mk-tag"><Marker kind={kind} />{children}</span>;
}

// Small compass triangle after a new pay value: orange down, green up.
export function Trend({ dir }: { dir: "up" | "down" }) {
  return dir === "down" ? (
    <svg className="trend" width="12" height="10" viewBox="0 0 14 12" role="img" aria-label="went down"><path d="M7 11.5L1.5 1.5L7 4.3L12.5 1.5Z" fill="#E8590C" stroke="#E8590C" strokeWidth="1" strokeLinejoin="round" /></svg>
  ) : (
    <svg className="trend" width="12" height="10" viewBox="0 0 14 12" role="img" aria-label="went up"><path d="M7 .5L12.5 10.5L7 7.7L1.5 10.5Z" fill="#2F9E44" stroke="#2F9E44" strokeWidth="1" strokeLinejoin="round" /></svg>
  );
}
