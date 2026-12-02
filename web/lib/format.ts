import type { JobVersion } from "./db";

export const fmtInt = (n: number | null | undefined) =>
  n === null || n === undefined ? "—" : Math.round(n).toLocaleString("en-US");

// 2714 -> "2.7k" (under 1,000 stays exact).
export const fmtK = (n: number) => (n < 1000 ? String(n) : `${(Math.floor(n / 100) / 10).toFixed(1).replace(/\.0$/, "")}k`);

export const fmtPct = (n: number | null | undefined) =>
  n === null || n === undefined ? "—" : `${Math.round(Number(n))}%`;

export const fmtDays = (n: number | null | undefined) =>
  n === null || n === undefined ? "—" : `${Math.round(Number(n))}d`;

export const fmtDate = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }) : "—";

// "Sep 22" (UTC), for compact lists where the year is clear from context.
export const fmtShortDate = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "—";

export const fmtMoney =(n: number | null | undefined, currency = "USD") =>
  n === null || n === undefined
    ? "—"
    : new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0, notation: "compact" }).format(n);

export function fmtPayRange(min: number | null, max: number | null, currency: string | null) {
  if (min === null && max === null) return null;
  const c = currency ?? "USD";
  if (min !== null && max !== null && min !== max) return `${fmtMoney(min, c)}–${fmtMoney(max, c)}/yr`;
  return `${fmtMoney(max ?? min, c)}/yr`;
}

// job_signals.ghost_signals codes -> plain facts. Never verdicts.
const FACT_LABELS: Record<string, string> = {
  open_90_plus_days: "Open 90+ days",
  role_lineage_180_plus_days: "Same role posted for 180+ days",
  reposted: "Reposted",
  publish_date_bumped: "Publish date bumped",
  duplicate_open_postings: "Duplicate open postings",
  always_accepting_language: "\"Always accepting\" wording",
  no_pay_listed: "No pay listed",
  no_named_team: "No named team",
  no_responsibilities_section: "No responsibilities section",
};

export const factLabel = (code: string) =>
  FACT_LABELS[code] ?? code.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

// job_version_changes / job_signals.change_signals codes -> plain facts.
const CHANGE_LABELS: Record<string, string> = {
  title_changed: "Title changed",
  location_changed: "Location changed",
  department_changed: "Department changed",
  employment_type_changed: "Employment type changed",
  workplace_type_changed: "Remote/onsite changed",
  description_edited: "Description edited",
  pay_added: "Pay range added",
  pay_removed: "Pay range removed",
  pay_raised: "Pay range raised",
  pay_lowered: "Pay range lowered",
  pay_changed: "Pay range changed",
  years_added: "Years of experience added",
  years_removed: "Years of experience removed",
  years_raised: "More years of experience asked",
  years_lowered: "Fewer years of experience asked",
  years_changed: "Years of experience changed",
  seniority_raised: "Title level raised",
  seniority_lowered: "Title level lowered",
};

export const changeLabel = (code: string) => CHANGE_LABELS[code] ?? factLabel(code);

// The words after a count: "1 title changed", "4 titles changed".
const COUNT_LABELS: Record<string, [one: string, many: string]> = {
  title_changed: ["title changed", "titles changed"],
  location_changed: ["location changed", "locations changed"],
  department_changed: ["department changed", "departments changed"],
  employment_type_changed: ["employment type changed", "employment types changed"],
  workplace_type_changed: ["remote/onsite setting changed", "remote/onsite settings changed"],
  description_edited: ["description edited", "descriptions edited"],
  pay_added: ["pay range added", "pay ranges added"],
  pay_removed: ["pay range removed", "pay ranges removed"],
  pay_raised: ["pay range raised", "pay ranges raised"],
  pay_lowered: ["pay range lowered", "pay ranges lowered"],
  pay_changed: ["pay range changed", "pay ranges changed"],
  years_added: ["posting added years of experience", "postings added years of experience"],
  years_removed: ["posting removed years of experience", "postings removed years of experience"],
  years_raised: ["posting asked for more experience", "postings asked for more experience"],
  years_lowered: ["posting asked for less experience", "postings asked for less experience"],
  years_changed: ["posting changed years of experience", "postings changed years of experience"],
  seniority_raised: ["title level raised", "title levels raised"],
  seniority_lowered: ["title level lowered", "title levels lowered"],
};
export const changeCountLabel = (code: string, n: number) =>
  COUNT_LABELS[code]?.[n === 1 ? 0 : 1] ?? changeLabel(code).toLowerCase();

// Raw field names from web.job history `changed` (used before change facts exist).
const FIELD_LABELS: Record<string, string> = {
  title: "Title changed",
  location: "Location changed",
  department: "Department changed",
  employment_type: "Employment type changed",
  workplace_type: "Remote/onsite changed",
  compensation: "Pay text changed",
  description: "Description edited",
};
export const fieldChangeLabel = (f: string) => FIELD_LABELS[f] ?? factLabel(f);

const PERIOD: Record<string, string> = { year: "yr", month: "mo", week: "wk", day: "day", hour: "hr" };

// One pay range in its own currency and period, as the posting stated it.
export function fmtPay(p: { min: number | null; max: number | null; currency: string | null; period: string | null } | null) {
  if (!p || (p.min === null && p.max === null)) return "not listed";
  const c = p.currency ?? "USD";
  const money = (n: number) => {
    try {
      return fmtMoney(n, c);
    } catch {
      return `${c} ${fmtInt(n)}`; // unknown currency code
    }
  };
  const per = p.period ? `/${PERIOD[p.period] ?? p.period}` : "";
  if (p.min !== null && p.max !== null && p.min !== p.max) return `${money(p.min)}–${money(p.max)}${per}`;
  return `${money((p.max ?? p.min) as number)}${per}`;
}

export function fmtYears(y: { min: number | null; max: number | null } | null) {
  if (!y || (y.min === null && y.max === null)) return "not listed";
  if (y.min !== null && y.max !== null && y.min !== y.max) return `${y.min}–${y.max} years`;
  if (y.min !== null && y.max === null) return `${y.min}+ years`;
  if (y.min === null) return `up to ${y.max} years`;
  return `${y.min} years`;
}

// ATS enum-ish values as words: "FullTime" / "full_time" → "Full-time",
// "OnSite" → "Onsite", "Contract" stays. Free text passes through readable.
const ATS_WORDS: Record<string, string> = {
  "full time": "Full-time", "fulltime": "Full-time", "part time": "Part-time", "parttime": "Part-time",
  "on site": "Onsite", "onsite": "Onsite", "on-site": "Onsite",
};
export function fmtAtsValue(s: string | null | undefined): string | null {
  if (!s || !s.trim()) return null;
  const words = s.trim().replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_\s]+/g, " ").toLowerCase();
  return ATS_WORDS[words] ?? words.charAt(0).toUpperCase() + words.slice(1);
}

const orNone = (s: string | null | undefined) => (s && s.trim() ? s : "none");

type Details = NonNullable<JobVersion["fact_details"]>;
const fromTo = (x: { from: string | null; to: string | null }) => `${orNone(x.from)} → ${orNone(x.to)}`;
const fromToAts = (x: { from: string | null; to: string | null }) =>
  `${fmtAtsValue(x.from) ?? "none"} → ${fmtAtsValue(x.to) ?? "none"}`;

// The "from → to" detail behind one change fact, or null. Pay/years
// differences where the posting text itself did not change (text_unchanged)
// are the model's, not the posting's, so they get no detail line.
function factDetail(fact: string, d: Details): string | null {
  const group = fact.replace(/_(changed|edited|added|removed|raised|lowered)$/, "");
  switch (group) {
    case "title":
    case "seniority": return d.title ? fromTo(d.title) : null;
    case "location": return d.location ? fromTo(d.location) : null;
    case "department": return d.department ? fromTo(d.department) : null;
    case "employment_type": return d.employment_type ? fromToAts(d.employment_type) : null;
    case "workplace_type": return d.workplace_type ? fromToAts(d.workplace_type) : null;
    case "pay": {
      if (!d.pay || d.pay.text_unchanged) return null;
      const { from, to, from_all, to_all } = d.pay;
      // Rows computed before the multi-range fix have only from / to.
      if (!from_all || !to_all) return `${fmtPay(from)} → ${fmtPay(to)}`;
      const list = (r: typeof from_all) => r.map(fmtPay).join(", ");
      if (!from_all.length) return `added ${list(to_all)}`;
      if (!to_all.length) return `removed ${list(from_all)}`;
      return `${list(from_all)} → ${list(to_all)}`;
    }
    case "years": return d.years && !d.years.text_unchanged ? `${fmtYears(d.years.from)} → ${fmtYears(d.years.to)}` : null;
    case "description": {
      const x = d.description;
      return x ? `${fmtInt(x.paragraphs_added)} paragraphs added, ${fmtInt(x.paragraphs_removed)} removed (${fmtInt(x.chars_from)} → ${fmtInt(x.chars_to)} characters)` : null;
    }
    default: return null;
  }
}

// "up" = better for an applicant (pay added/raised, fewer years asked),
// "down" = the reverse. A color hint only; the label states the fact.
const TONE: Record<string, "up" | "down"> = {
  pay_added: "up", pay_raised: "up", years_lowered: "up", years_removed: "up",
  pay_removed: "down", pay_lowered: "down", years_raised: "down", years_added: "down",
};

export type ChangeBubble = { label: string; detail: string | null; tone: "up" | "down" | null };

// One bubble per change fact of a version, each with its from → to line.
// A title change that is also a level change shows the title line once.
export function changeBubbles(facts: string[], d: Details): ChangeBubble[] {
  const seen = new Set<string>();
  return facts.map((f) => {
    let detail = factDetail(f, d);
    if (detail && seen.has(detail)) detail = null;
    if (detail) seen.add(detail);
    return { label: changeLabel(f), detail, tone: TONE[f] ?? null };
  });
}

// "At least" company count for headlines: 2,0xx -> "2K+", 1,450 -> "1.4K+", 850 -> "800+".
export const fmtCompaniesAtLeast = (n: number) =>
  n >= 1000 ? `${Math.floor(n / 100) / 10}K+`.replace(".0K", "K") : `${Math.floor(n / 100) * 100}+`;

// Card-sized job title: the role itself. Drops what postings tack on after it:
// " — Remote, $200k-$400k/yr + equity", " | Berlin", " at Company", "(Remote)".
export function coreTitle(title: string, company = ""): string {
  let t = title.trim();
  const cut = t.search(/\s+[—–|]\s+|\s-\s+/); // spaced dash or pipe starts the extras
  if (cut > 3) t = t.slice(0, cut);
  t = t.replace(/\s*\((?:remote|hybrid|on-?site|us|usa|uk|eu|[^)]*\$[^)]*)\)\s*$/i, "");
  if (company) {
    const esc = company.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    t = t.replace(new RegExp(`\\s+(?:at|@)\\s+${esc}\\s*$`, "i"), "");
  }
  t = t.replace(/\s+/g, " ").trim();
  return t.length >= 3 ? t : title.trim();
}

// "US; Berlin; Brazil; Canada" -> "US; Berlin +2 more"
export function shortWhere(where: string | null | undefined, keep = 2): string {
  if (!where) return "";
  const parts = where.split(/\s*;\s*/).filter(Boolean);
  return parts.length <= keep + 1 ? parts.join("; ") : `${parts.slice(0, keep).join("; ")} +${parts.length - keep} more`;
}
