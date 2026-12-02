// /jobs search: URL query string <-> web.search_jobs() arguments.
// Only known values pass; anything else is dropped (never sent to the DB).

export const PAGE_SIZE = 25;
const MAX_OFFSET = 10_000; // web.search_jobs caps offset here

export const WORK_MODELS = ["remote", "hybrid", "onsite"] as const;
// enrich.py RESPONSE_SCHEMA seniority enum, in display order
export const LEVELS = ["intern", "junior", "mid", "senior", "staff", "principal", "manager", "director", "vp", "exec"] as const;
export const SORTS = ["newest", "oldest", "pay"] as const;

export const LEVEL_LABELS: Record<string, string> = {
  intern: "Intern", junior: "Junior", mid: "Mid", senior: "Senior", staff: "Staff",
  principal: "Principal", manager: "Manager", director: "Director", vp: "VP", exec: "Executive",
  unknown: "Not stated",
};
// display order for work-model bars; "unknown" = the posting does not say
export const WORK_KEYS = ["onsite", "hybrid", "remote", "unknown"] as const;
export const WORK_LABELS: Record<string, string> = { remote: "Remote", hybrid: "Hybrid", onsite: "Onsite", unknown: "Not stated" };
export const SORT_LABELS: Record<string, string> = { newest: "Newest first", oldest: "Open longest", pay: "Highest USD pay" };

export type Search = {
  q: string;
  location: string;
  exclude: string[]; // company names to hide
  work: (typeof WORK_MODELS)[number] | null;
  level: (typeof LEVELS)[number] | null;
  pay: boolean;     // only postings that list pay
  visa: boolean;    // only postings that say they sponsor visas
  fresh: boolean;   // posted in the last 7 days
  old: boolean;     // open 90+ days
  reposted: boolean; // posted again after an earlier posting closed
  sort: (typeof SORTS)[number];
  page: number;     // 1-based
};

type Raw = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const pick = <T extends string>(v: string, allowed: readonly T[]): T | null =>
  (allowed as readonly string[]).includes(v) ? (v as T) : null;
const clean = (v: string, max: number) => v.replace(/\s+/g, " ").trim().slice(0, max);

// ?exclude=SpaceX&exclude=Anduril -> ["SpaceX", "Anduril"] (at most 10, 60 characters each;
// one parameter per company because names can contain commas)
const MAX_EXCLUDE = 10;
const parseExclude = (v: string | string[] | undefined) =>
  [...new Set((Array.isArray(v) ? v : v ? [v] : []).map((x) => clean(x, 60)).filter(Boolean))].slice(0, MAX_EXCLUDE);

export const maxPage = () => Math.floor(MAX_OFFSET / PAGE_SIZE) + 1;

export function parseSearch(raw: Raw): Search {
  const page = Number.parseInt(one(raw.page), 10);
  return {
    q: clean(one(raw.q), 200),
    location: clean(one(raw.location), 100),
    exclude: parseExclude(raw.exclude),
    work: pick(one(raw.work), WORK_MODELS),
    level: pick(one(raw.level), LEVELS),
    pay: one(raw.pay) === "1",
    visa: one(raw.visa) === "1",
    fresh: one(raw.fresh) === "1",
    old: one(raw.old) === "1",
    reposted: one(raw.reposted) === "1",
    sort: pick(one(raw.sort), SORTS) ?? "newest",
    page: Number.isFinite(page) && page >= 1 ? Math.min(page, maxPage()) : 1,
  };
}

// True when the search differs from the default list (newest open jobs).
export const isFiltered = (s: Search) =>
  !!(s.q || s.location || s.exclude.length || s.work || s.level || s.pay || s.visa || s.fresh || s.old || s.reposted || s.sort !== "newest" || s.page > 1);

// Canonical query string for a search (defaults left out), e.g. for paging links.
export function searchQuery(s: Search, page = s.page): string {
  const p = new URLSearchParams();
  if (s.q) p.set("q", s.q);
  if (s.location) p.set("location", s.location);
  for (const name of s.exclude) p.append("exclude", name);
  if (s.work) p.set("work", s.work);
  if (s.level) p.set("level", s.level);
  if (s.pay) p.set("pay", "1");
  if (s.visa) p.set("visa", "1");
  if (s.fresh) p.set("fresh", "1");
  if (s.old) p.set("old", "1");
  if (s.reposted) p.set("reposted", "1");
  if (s.sort !== "newest") p.set("sort", s.sort);
  if (page > 1) p.set("page", String(page));
  const qs = p.toString();
  return qs ? `?${qs}` : "";
}

// "New York, NY · Hybrid · Senior" meta line for job rows (missing parts skipped)
export const jobMeta = (j: { location: string | null; work_model: string | null; seniority: string | null }) =>
  [j.location, j.work_model && (WORK_LABELS[j.work_model] ?? j.work_model), j.seniority && (LEVEL_LABELS[j.seniority] ?? j.seniority)]
    .filter(Boolean)
    .join(" · ");
