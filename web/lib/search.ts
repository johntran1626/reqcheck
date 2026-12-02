import { changeLabel } from "./format.ts";

// /jobs search: URL query string <-> web.search_jobs() arguments.
// Only known values pass; anything else is dropped (never sent to the DB).

export const PAGE_SIZE = 25;
const MAX_OFFSET = 10_000; // web.search_jobs caps offset here

export const WORK_MODELS = ["remote", "hybrid", "onsite"] as const;
// enrich.py RESPONSE_SCHEMA seniority enum, in display order
export const LEVELS = ["intern", "junior", "mid", "senior", "staff", "principal", "manager", "director", "vp", "exec"] as const;
// "In this search, last 7 days" box: click one to list just those postings
export const WEEKS = ["new", "closed", "edited", "pay_changed", "pay_raised", "pay_lowered"] as const;
export const WEEK_LABELS: Record<string, string> = {
  new: "New", closed: "Closed", edited: "Edited", pay_changed: "Pay adjusted", pay_raised: "Pay raised", pay_lowered: "Pay lowered",
};
// CSV builder: "changed after posting" facts (job_version_changes.changes), grouped for the form.
export const CHANGE_GROUPS: { title: string; facts: string[] }[] = [
  { title: "Pay", facts: ["pay_raised", "pay_lowered", "pay_changed", "pay_added", "pay_removed"] },
  { title: "Years of experience", facts: ["years_raised", "years_lowered", "years_changed", "years_added", "years_removed"] },
  { title: "Title level", facts: ["seniority_raised", "seniority_lowered"] },
  { title: "Other edits", facts: ["title_changed", "location_changed", "department_changed", "employment_type_changed", "workplace_type_changed", "description_edited"] },
];
export const CHANGE_FACTS: readonly string[] = CHANGE_GROUPS.flatMap((g) => g.facts);
export const DEFAULT_CHANGE_DAYS = 30;
export const MAX_CHANGE_DAYS = 730; // web.search_jobs clamps to this
const parseDays = (v: string) => (/^\d{1,3}$/.test(v) && Number(v) >= 1 ? Math.min(Number(v), MAX_CHANGE_DAYS) : DEFAULT_CHANGE_DAYS);

// CSV builder typed filters: one row per field, "Job title contains engineer", "Days open >= 90".
// URL: f_<key>=value, f_<key>_op=operator, f_<key>_to=second value (between only).
export const TEXT_FIELDS = [
  { key: "title", label: "Job title" },
  { key: "company", label: "Company" },
  { key: "location", label: "Location" },
  { key: "department", label: "Department" },
] as const;
export const NUM_FIELDS = [
  { key: "age", label: "Days open", ph: "90" },
  { key: "posted_ago", label: "Days since posted", ph: "30" },
  { key: "closed_ago", label: "Days since closed", ph: "14" },
  { key: "lineage", label: "Role age (days since first posted)", ph: "180" },
  { key: "paymin", label: "Pay minimum (USD/yr)", ph: "120000" },
  { key: "paymax", label: "Pay maximum (USD/yr)", ph: "200000" },
  { key: "reposts", label: "Earlier closed postings", ph: "1" },
  { key: "edits", label: "Edits since posting", ph: "2" },
  { key: "dupes", label: "Duplicate open postings", ph: "0" },
] as const;
export const TEXT_OPS: Record<string, string> = { contains: "contains", not_contains: "does not contain", is: "is exactly", starts: "starts with" };
export const NUM_OPS: Record<string, string> = { eq: "=", ne: "!=", gte: ">=", lte: "<=", gt: ">", lt: "<", between: "BETWEEN" };
const SIGNS: Record<string, string> = { "=": "eq", "==": "eq", "!=": "ne", "<>": "ne", ">=": "gte", "<=": "lte", ">": "gt", "<": "lt" };

export type Filter = { key: string; op: string; a: string; b?: string };
const NUM_RE = /^\$?\s*(-?\d[\d,]{0,11}(?:\.\d{1,4})?)\s*(k?)$/i;
const toNum = (v: string): string | null => {
  const m = NUM_RE.exec(v.trim());
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, "")) * (m[2] ? 1000 : 1);
  return Number.isFinite(n) && Math.abs(n) <= 1e12 ? String(n) : null;
};

// The value box also takes typed forms: ">=90", "< 30", "100000-200000", "90 to 180", "150k".
function numberFilter(key: string, rawOp: string, rawA: string, rawB: string): Filter | null {
  let op = rawOp in NUM_OPS ? rawOp : "eq";
  let a = rawA.trim();
  let b = rawB.trim();
  const typed = /^(>=|<=|<>|!=|==|=|>|<)\s*(.+)$/.exec(a);
  if (typed) {
    op = SIGNS[typed[1]];
    a = typed[2];
  } else {
    const range = /^(\d[\d,.]*k?)\s*(?:\.\.|\bto\b|-)\s*(\d[\d,.]*k?)$/i.exec(a);
    if (range && toNum(range[1]) !== null && toNum(range[2]) !== null) {
      op = "between";
      a = range[1];
      b = range[2];
    }
  }
  const x = toNum(a);
  if (x === null) return null;
  if (op !== "between") return { key, op, a: x };
  const y = toNum(b);
  if (y === null) return null;
  return Number(x) <= Number(y) ? { key, op, a: x, b: y } : { key, op, a: y, b: x };
}

const filterParams = (s: { filters: Filter[] }): [string, string][] =>
  s.filters.flatMap((f): [string, string][] => {
    const rows: [string, string][] = [[`f_${f.key}`, f.a], [`f_${f.key}_op`, f.op]];
    if (f.b !== undefined) rows.push([`f_${f.key}_to`, f.b]);
    return rows;
  });

const filterLabel = (f: Filter) => {
  const text = TEXT_FIELDS.find((x) => x.key === f.key);
  if (text) return `${text.label} ${TEXT_OPS[f.op]} “${f.a}”`;
  const label = NUM_FIELDS.find((x) => x.key === f.key)?.label ?? f.key;
  const n = (v: string) => Number(v).toLocaleString("en-US");
  return f.op === "between" ? `${label} ${n(f.a)} to ${n(f.b ?? "")}` : `${label} ${NUM_OPS[f.op]} ${n(f.a)}`;
};
export const SORTS = ["newest", "oldest", "pay"] as const;
// The CSV builder offers more; /jobs and the API keep the three above.
export const BUILDER_SORTS = [
  "newest", "oldest", "changed", "closed", "pay", "paymin", "paylow", "company", "roles", "title",
] as const;

export const LEVEL_LABELS: Record<string, string> = {
  intern: "Intern", junior: "Junior", mid: "Mid", senior: "Senior", staff: "Staff",
  principal: "Principal", manager: "Manager", director: "Director", vp: "VP", exec: "Executive",
  unknown: "Not stated",
};
// display order for work-model bars; "unknown" = the posting does not say
export const WORK_KEYS = ["onsite", "hybrid", "remote", "unknown"] as const;
export const WORK_LABELS: Record<string, string> = { remote: "Remote", hybrid: "Hybrid", onsite: "Onsite", unknown: "Not stated" };
export const SORT_LABELS: Record<string, string> = {
  newest: "Newest first", oldest: "Oldest posting first", pay: "Highest USD pay",
  paymin: "Highest USD minimum pay", paylow: "Lowest USD pay", changed: "Recently changed (edit, pay change, close)",
  closed: "Newest closed", company: "Company A to Z", roles: "Company with most postings first", title: "Title A to Z",
};

export type Search = {
  q: string;
  location: string;
  company: string;  // company slug: all of its postings, not grouped
  exclude: string[]; // company names to hide
  work: (typeof WORK_MODELS)[number] | null;
  level: (typeof LEVELS)[number] | null;
  pay: boolean;     // only postings that list pay
  minPay: number | null; // USD per year: postings whose listed pay reaches it
  visa: boolean;    // only postings that say they sponsor visas
  fresh: boolean;   // posted in the last 7 days
  old: boolean;     // open 90+ days
  reposted: boolean; // posted again after an earlier posting closed
  changed: boolean;  // edited after going live (any change fact)
  week: (typeof WEEKS)[number] | null; // only postings with this activity in the last 7 days
  facts: string[];   // CSV builder: postings with ANY of these change facts ...
  days: number;      // ... recorded in the last N days (1-730)
  filters: Filter[]; // CSV builder: typed text/number filters (all must hold)
  closed: boolean;   // CSV builder: include closed postings
  every: boolean;    // CSV builder: every posting, not one row per company + title
  sort: (typeof BUILDER_SORTS)[number];
  page: number;     // 1-based
};

type Raw = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const pick = <T extends string>(v: string, allowed: readonly T[]): T | null =>
  (allowed as readonly string[]).includes(v) ? (v as T) : null;
const clean = (v: string, max: number) => v.replace(/\s+/g, " ").trim().slice(0, max);

// Search words: _ , ; / | count as spaces ("software_engineer", "backend, stripe"). Hyphens stay.
const cleanQuery = (v: string, max: number) => clean(v.replace(/[_,;/|]+/g, " "), max);
export const queryWords = (q: string) => q.split(" ").filter(Boolean);

// ?exclude=SpaceX&exclude=Anduril -> ["SpaceX", "Anduril"] (at most 10, 60 characters each;
// one parameter per company because names can contain commas)
const MAX_EXCLUDE = 10;
const parseExclude = (v: string | string[] | undefined) =>
  [...new Set((Array.isArray(v) ? v : v ? [v] : []).flatMap((x) => x.split(/\r?\n/)).map((x) => clean(x, 60)).filter(Boolean))].slice(0, MAX_EXCLUDE);

// "150000", "$150,000" or "150k" -> 150000; anything else (or 0) -> null
export function parseMinPay(v: string): number | null {
  const m = /^\$?\s*(\d[\d,]{0,11}(?:\.\d+)?)\s*(k?)$/i.exec(v.trim());
  if (!m) return null;
  const n = Math.round(Number(m[1].replace(/,/g, "")) * (m[2] ? 1000 : 1));
  return n > 0 && n <= 100_000_000 ? n : null;
}

const parseFacts = (v: string | string[] | undefined) =>
  [...new Set((Array.isArray(v) ? v : v ? [v] : []).filter((x) => CHANGE_FACTS.includes(x)))];

function parseFilters(raw: Raw): Filter[] {
  const out: Filter[] = [];
  for (const f of TEXT_FIELDS) {
    const a = clean(one(raw[`f_${f.key}`]), 200);
    const op = one(raw[`f_${f.key}_op`]);
    if (a) out.push({ key: f.key, op: op in TEXT_OPS ? op : "contains", a });
  }
  for (const f of NUM_FIELDS) {
    const x = numberFilter(f.key, one(raw[`f_${f.key}_op`]), one(raw[`f_${f.key}`]), one(raw[`f_${f.key}_to`]));
    if (x) out.push(x);
  }
  return out;
}

export const maxPage =() => Math.floor(MAX_OFFSET / PAGE_SIZE) + 1;

export function parseSearch(raw: Raw): Search {
  const page = Number.parseInt(one(raw.page), 10);
  return {
    q: cleanQuery(one(raw.q), 200),
    location: clean(one(raw.location), 100),
    company: /^[a-z0-9-]{1,100}$/.test(one(raw.company)) ? one(raw.company) : "",
    exclude: parseExclude(raw.exclude),
    work: pick(one(raw.work), WORK_MODELS),
    level: pick(one(raw.level), LEVELS),
    pay: one(raw.pay) === "1",
    minPay: parseMinPay(one(raw.minpay)),
    visa: one(raw.visa) === "1",
    fresh: one(raw.fresh) === "1",
    old: one(raw.old) === "1",
    reposted: one(raw.reposted) === "1",
    changed: one(raw.changed) === "1",
    week: pick(one(raw.week), WEEKS),
    facts: parseFacts(raw.fact),
    days: parseDays(one(raw.days)),
    filters: parseFilters(raw),
    closed: one(raw.closed) === "1",
    every: one(raw.all) === "1",
    sort: pick(one(raw.sort), BUILDER_SORTS) ?? "newest",
    page: Number.isFinite(page) && page >= 1 ? Math.min(page, maxPage()) : 1,
  };
}

// The export route's query string -> Search. Repeated keys (exclude) become arrays, exactly as
// Next hands them to the /jobs page, so a CSV gets the same Search as the page that linked to it.
export function searchFromParams(params: URLSearchParams): Search {
  const raw: Raw = {};
  for (const k of new Set(params.keys())) {
    const all = params.getAll(k);
    raw[k] = all.length > 1 ? all : all[0];
  }
  return parseSearch(raw);
}

// True when the search differs from the default list (newest open jobs).
export const isFiltered = (s: Search) =>
  !!(s.q || s.location || s.company || s.exclude.length || s.work || s.level || s.pay || s.minPay || s.visa || s.fresh || s.old || s.reposted || s.changed || s.week || s.facts.length || s.filters.length || s.closed || s.every || s.sort !== "newest" || s.page > 1);

// Canonical query string for a search (defaults left out), e.g. for paging links.
export function searchQuery(s: Search, page = s.page): string {
  const p = new URLSearchParams();
  if (s.q) p.set("q", s.q);
  if (s.location) p.set("location", s.location);
  if (s.company) p.set("company", s.company);
  for (const name of s.exclude) p.append("exclude", name);
  if (s.work) p.set("work", s.work);
  if (s.level) p.set("level", s.level);
  if (s.pay) p.set("pay", "1");
  if (s.minPay) p.set("minpay", String(s.minPay));
  if (s.visa) p.set("visa", "1");
  if (s.fresh) p.set("fresh", "1");
  if (s.old) p.set("old", "1");
  if (s.reposted) p.set("reposted", "1");
  if (s.changed) p.set("changed", "1");
  if (s.week) p.set("week", s.week);
  for (const [k, v] of filterParams(s)) p.set(k, v);
  for (const f of s.facts) p.append("fact", f);
  if (s.facts.length && s.days !== DEFAULT_CHANGE_DAYS) p.set("days", String(s.days));
  if (s.closed) p.set("closed", "1");
  if (s.every) p.set("all", "1");
  if (s.sort !== "newest") p.set("sort", s.sort);
  if (page > 1) p.set("page", String(page));
  const qs = p.toString();
  return qs ? `?${qs}` : "";
}

// Collapse multi-location floods ("A; B; C; D; E") to a few + "+N more locations"
export function shortLocation(location: string | null | undefined, max = 3, prefer?: string | null): string | null {
  if (!location) return null;
  const seen = new Set<string>();
  let parts: string[] = [];
  for (const raw of location.split(/\s*;\s*/)) {
    const cleanLoc = raw.trim().replace(/^anywhere\s+in,?\s+/i, "");
    if (cleanLoc && !seen.has(cleanLoc)) {
      seen.add(cleanLoc);
      parts.push(cleanLoc);
    }
  }
  if (parts.length === 0) return null;
  const needle = prefer?.trim().toLowerCase();
  if (needle && parts.length > max) {
    const bySub = (p: string) => p.toLowerCase().includes(needle);
    let matched = parts.filter(bySub);
    if (matched.length === 0) {
      const terms = needle.split(/[\s,]+/).filter(Boolean);
      if (terms.length > 1) matched = parts.filter((p) => { const low = p.toLowerCase(); return terms.every((t) => low.includes(t)); });
    }
    if (matched.length > 0) {
      const hit = new Set(matched);
      parts = [...matched, ...parts.filter((p) => !hit.has(p))];
    }
  }
  if (parts.length <= max) return parts.join("; ");
  const rest = parts.length - max;
  return `${parts.slice(0, max).join("; ")} +${rest} more ${rest === 1 ? "location" : "locations"}`;
}

// "New York, NY · Hybrid · Senior" meta line for job rows (missing parts skipped)
export const jobMeta = (j: { location: string | null; work_model: string | null; seniority: string | null }, preferLocation?: string | null) =>
  [shortLocation(j.location, 3, preferLocation), j.work_model && (WORK_LABELS[j.work_model] ?? j.work_model), j.seniority && (LEVEL_LABELS[j.seniority] ?? j.seniority)]
    .filter(Boolean)
    .join(" · ");

// Saved searches store the filters as JSON: defaults and the page left out.
export type Filters = Record<string, string | boolean | string[]>;

export function toFilters(s: Search): Filters {
  const f: Filters = {};
  if (s.q) f.q = s.q;
  if (s.location) f.location = s.location;
  if (s.company) f.company = s.company;
  if (s.exclude.length) f.exclude = [...s.exclude].sort();
  if (s.work) f.work = s.work;
  if (s.level) f.level = s.level;
  if (s.minPay) f.minpay = String(s.minPay);
  for (const k of ["pay", "visa", "fresh", "old", "reposted", "changed"] as const) if (s[k]) f[k] = true;
  if (s.week) f.week = s.week;
  for (const [k, v] of filterParams(s)) f[k] = v;
  if (s.sort !== "newest") f.sort = s.sort;
  return f;
}

export const hasFilters = (s: Search) => Object.keys(toFilters(s)).length > 0;

// Stored JSON goes back through parseSearch, so unknown or outdated values drop out.
export function fromFilters(f: Filters): Search {
  const raw: Raw = {};
  for (const [k, v] of Object.entries(f ?? {})) {
    if (k !== "page") raw[k] = v === true ? "1" : v === false ? undefined : v;
  }
  return parseSearch(raw);
}

// The filters in words, for the saved list and the suggested name.
export function describeSearch(s: Search): string[] {
  return [
    s.q && `“${s.q}”`,
    s.location,
    s.company && `Company: ${s.company}`,
    s.work && WORK_LABELS[s.work],
    s.level && LEVEL_LABELS[s.level],
    ...s.filters.map(filterLabel),
    s.pay && "Lists pay",
    s.minPay && `Pay $${s.minPay.toLocaleString("en-US")}+`,
    s.visa && "Sponsors visas",
    s.fresh && "Posted this week",
    s.old && "Open 90+ days",
    s.reposted && "Reposted",
    s.changed && "Edited after posting",
    s.week && `${WEEK_LABELS[s.week]} in the last 7 days`,
    s.facts.length > 0 && `${s.facts.map(changeLabel).join(" or ")} in the last ${s.days} days`,
    s.closed && "Includes closed postings",
    s.every && "Every posting",
    s.exclude.length > 0 && `Hides ${s.exclude.join(", ")}`,
    s.sort !== "newest" && SORT_LABELS[s.sort],
  ].filter((x): x is string => !!x);
}

// "Exporting: Remote, Pay $150,000+, Newest first · 214 rows" (shown next to the CSV link).
export function exportSummary(s: Search, total: number): string {
  const filters = describeSearch(s).filter((x) => x !== SORT_LABELS[s.sort]);
  return `${filters.length ? filters.join(", ") : "All open jobs"} · Sort: ${SORT_LABELS[s.sort]} · ${total.toLocaleString("en-US")} ${total === 1 ? "row" : "rows"}`;
}

export const suggestName = (s: Search) => describeSearch(s).join(", ").replace(/[“”]/g, "").slice(0, 80);

/** Page numbers to show in the pager: first, current, last (plus the neighbour at either end); null = "…" gap. */
export function pageList(page: number, last: number): (number | null)[] {
  const want = new Set([1, last, page]);
  if (page === 1) want.add(2);
  if (page === last) want.add(last - 1);
  const nums = [...want].filter((n) => n >= 1 && n <= last).sort((a, b) => a - b);
  const out: (number | null)[] = [];
  nums.forEach((n, i) => {
    if (i > 0 && n - nums[i - 1] > 1) out.push(n - nums[i - 1] === 2 ? n - 1 : null);
    out.push(n);
  });
  return out;
}
