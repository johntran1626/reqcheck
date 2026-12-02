// A posting's history as a dated list of events (home page card, job page).
// Facts only: every event is something the job board showed on that date.
// Pure: no DB, so tests/history.test.ts can pin it.
import type { Job, JobVersion, PayRange } from "./db.ts";
import { changeBubbles, changeLabel, fieldChangeLabel, fmtAtsValue, fmtDate, fmtInt, fmtPay, fmtYears } from "./format.ts";

// Marker kinds (app/ui/marker.tsx): posted, pay up, pay down, closed, reposted, open a long time, and
// one kind per edited field (title, level, location, remote/onsite, team, employment type, years,
// description); "edit" = any other edit (formatting only).
export type EventKind = "post" | "up" | "padd" | "down" | "close" | "repost" | "old"
  | "edit" | "title" | "level" | "place" | "remote" | "team" | "type" | "years" | "desc" | "pay";

const EDIT_KINDS = new Set<EventKind>(["edit", "title", "level", "place", "remote", "team", "type", "years", "desc", "pay"]);
export const isEdit = (k: EventKind) => EDIT_KINDS.has(k);

// Change fact code or changed field name -> marker kind. Pay keeps its up/down colors.
const FIELD_KIND: Record<string, EventKind> = {
  title: "title", seniority: "level", location: "place", workplace_type: "remote", department: "team",
  employment_type: "type", years: "years", description: "desc", pay: "pay", compensation: "pay",
};
export function factKind(f: string): EventKind {
  if (PAY_KIND[f]) return PAY_KIND[f];
  return FIELD_KIND[f.replace(/_(changed|edited|added|removed|raised|lowered)$/, "")] ?? "edit";
}

export type HistoryEvent = {
  kind: EventKind;
  title: string;          // "Pay range lowered"
  detail: string | null;  // "$185K–$220K/yr → $170K–$205K/yr"
  date: string;           // ISO timestamp
  before: string | null;  // job page before/after panel
  after: string | null;
  dir: "up" | "down" | null; // pay went up/down: small triangle after the new value
  fact: string | null;    // change fact code, if any
};

const DAY = 86_400_000;

// Only pay gets the up/down colors.
const PAY_KIND: Record<string, EventKind> = { pay_raised: "up", pay_added: "padd", pay_lowered: "down", pay_removed: "down" };

const orNone = (s: string | null | undefined) => (s && s.trim() ? s : "none");
const payList = (r: PayRange[] | undefined, one: PayRange | null) =>
  r ? (r.length ? r.map(fmtPay).join(", ") : "No pay listed") : one ? fmtPay(one) : "No pay listed";

type Details = NonNullable<JobVersion["fact_details"]>;

// Before / after values behind one change fact, or null when we only know that it changed.
export function factBeforeAfter(fact: string, d: Details): { before: string; after: string } | null {
  const group = fact.replace(/_(changed|edited|added|removed|raised|lowered)$/, "");
  switch (group) {
    case "title":
    case "seniority": return d.title ? { before: orNone(d.title.from), after: orNone(d.title.to) } : null;
    case "location": return d.location ? { before: orNone(d.location.from), after: orNone(d.location.to) } : null;
    case "department": return d.department ? { before: orNone(d.department.from), after: orNone(d.department.to) } : null;
    case "employment_type":
      return d.employment_type ? { before: fmtAtsValue(d.employment_type.from) ?? "none", after: fmtAtsValue(d.employment_type.to) ?? "none" } : null;
    case "workplace_type":
      return d.workplace_type ? { before: fmtAtsValue(d.workplace_type.from) ?? "none", after: fmtAtsValue(d.workplace_type.to) ?? "none" } : null;
    case "pay":
      if (!d.pay || d.pay.text_unchanged) return null;
      return { before: payList(d.pay.from_all, d.pay.from), after: payList(d.pay.to_all, d.pay.to) };
    case "years":
      return d.years && !d.years.text_unchanged ? { before: fmtYears(d.years.from), after: fmtYears(d.years.to) } : null;
    case "description": {
      const x = d.description;
      if (!x) return null;
      return {
        before: `${fmtInt(x.chars_from)} characters`,
        after: `${fmtInt(x.chars_to)} characters: ${fmtInt(x.paragraphs_added)} paragraphs added, ${fmtInt(x.paragraphs_removed)} removed`,
      };
    }
    default: return null;
  }
}

function versionEvents(v: JobVersion): HistoryEvent[] {
  const facts = v.facts ?? [];
  if (facts.length === 0) {
    // Change facts come from the daily refresh; until then, name the fields that differ.
    const fields = v.changed ?? [];
    if (fields.length === 0) {
      return [{ kind: "edit", title: "Formatting changed", detail: null, date: v.captured_at, before: null, after: null, dir: null, fact: null }];
    }
    return fields.map((f) => ({ kind: factKind(f), title: fieldChangeLabel(f), detail: null, date: v.captured_at, before: null, after: null, dir: null, fact: null }));
  }
  const bubbles = changeBubbles(facts, v.fact_details ?? {});
  return facts.map((f, i) => {
    const kind = factKind(f);
    const ba = factBeforeAfter(f, v.fact_details ?? {});
    return {
      kind, title: changeLabel(f), detail: bubbles[i]?.detail ?? null, date: v.captured_at,
      before: ba?.before ?? null, after: ba?.after ?? null,
      dir: kind === "up" ? "up" : kind === "down" ? "down" : null, fact: f,
    };
  });
}

// The events of one edit, from its change facts (follow feed, dashboard strip): same labels as the job page.
export function editEvents(at: string, facts: string[], details: Details): HistoryEvent[] {
  return versionEvents({ version: 2, captured_at: at, facts, fact_details: details, changed: null } as JobVersion);
}

const plural = (n: number, one: string, many = `${one}s`) => `${fmtInt(n)} ${n === 1 ? one : many}`;

// Every event of one posting, oldest first.
export function jobEvents(j: Job): HistoryEvent[] {
  const out: HistoryEvent[] = [];
  const v1 = j.history.find((v) => v.version === 1);
  const seen = v1?.captured_at ?? j.first_seen_at;
  // The board's own publish date, when it is clearly earlier than our first look.
  const postedEarlier = !!(j.posted_at && Date.parse(seen) - Date.parse(j.posted_at) > DAY);
  const prior = j.counts.prior_closed_postings;
  const where = [j.location, fmtAtsValue(j.employment_type)].filter(Boolean).join(", ");
  const firstAfter = `${j.title}${where ? `, ${where}` : ""}`;

  if (prior > 0 && j.counts.last_prior_closed_at) {
    out.push({
      kind: "close", title: "Earlier posting closed",
      detail: `Same role, posted ${plural(prior, "time")} before this one`,
      date: j.counts.last_prior_closed_at, before: "Open on the job board.", after: "Taken off the job board.", dir: null, fact: null,
    });
  }
  if (prior > 0) {
    out.push({
      kind: "repost", title: "Reposted",
      detail: j.counts.last_prior_closed_at ? `Same role again, after the earlier posting closed ${fmtDate(j.counts.last_prior_closed_at)}` : "Same role again",
      date: postedEarlier ? j.posted_at! : seen,
      before: j.counts.last_prior_closed_at ? `Closed on ${fmtDate(j.counts.last_prior_closed_at)}.` : "Closed.",
      after: `Posted again: ${firstAfter}.`, dir: null, fact: null,
    });
  } else if (postedEarlier) {
    out.push({
      kind: "post", title: "Posted", detail: `Publish date on the job board; first seen by ReqCheck ${fmtDate(seen)}`,
      date: j.posted_at!, before: "Not on the job board.", after: `${firstAfter}.`, dir: null, fact: null,
    });
  } else if (j.is_initial_load) {
    out.push({
      kind: "post", title: "First seen", detail: `Already open when ReqCheck started tracking ${j.company.name}`,
      date: seen, before: null, after: `${firstAfter}.`, dir: null, fact: null,
    });
  } else {
    out.push({
      kind: "post", title: "Posted", detail: "First seen on the job board",
      date: seen, before: "Not on the job board.", after: `${firstAfter}.`, dir: null, fact: null,
    });
  }

  for (const v of j.history.filter((x) => x.version > 1).sort((a, b) => a.version - b.version)) out.push(...versionEvents(v));

  if (!j.is_open && j.closed_at) {
    const days = j.posting_age_days === null ? null : Math.floor(j.posting_age_days);
    out.push({
      kind: "close", title: "Closed", detail: "Taken off the job board",
      date: j.closed_at, before: "Open on the job board.",
      after: days === null ? "Taken off the job board." : `Taken off the job board after ${plural(days, "day")}.`, dir: null, fact: null,
    });
  }
  // Stable sort keeps same-day events in the order above.
  return out.map((e, i) => ({ e, i })).sort((a, b) => Date.parse(a.e.date) - Date.parse(b.e.date) || a.i - b.i).map((x) => x.e);
}

// The `max` most recent events, for a small card. Bare description edits go
// first when there are too many, since they say the least.
export function shortHistory(events: HistoryEvent[], max = 4): HistoryEvent[] {
  let list = events;
  if (list.length > max) list = list.filter((e) => e.fact !== "description_edited");
  return list.slice(-max);
}

// Changes after going live (not counting the first posting or closes).
export const changeCount = (events: HistoryEvent[]) =>
  events.filter((e) => isEdit(e.kind) || e.kind === "up" || e.kind === "down" || e.kind === "padd").length;

// Free history window (pricing plan 2026-12-06): without a paid plan, edits and pay changes
// older than this many days are held back; the posting's own lifecycle (posted, reposted,
// closed) always shows. Applied only when billing is on (see FREE_HISTORY_CAP in billing-config).
export const FREE_HISTORY_DAYS = 30;

export function splitFreeHistory(events: HistoryEvent[], now: number): { shown: HistoryEvent[]; held: HistoryEvent[] } {
  const cutoff = now - FREE_HISTORY_DAYS * DAY;
  const shown: HistoryEvent[] = [];
  const held: HistoryEvent[] = [];
  for (const e of events) {
    const isChange = isEdit(e.kind) || e.kind === "up" || e.kind === "down" || e.kind === "padd";
    (isChange && Date.parse(e.date) < cutoff ? held : shown).push(e);
  }
  return { shown, held };
}

/** Split for the current moment (kept out of page components, which must stay pure). */
export function splitFreeHistoryNow(events: HistoryEvent[]) {
  return splitFreeHistory(events, Date.now());
}
