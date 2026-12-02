// Company-name search for the big search bar (autocomplete in the browser) and
// /check (when the input is a name, not a link). Pure functions, no imports:
// unit-tested with `npm test`.

export type CompanyIndexEntry = {
  slug: string;
  name: string;
  open_jobs: number;
  pct_open_with_pay: number | null;
  median_open_age_days: number | null;
  median_usd_annual_pay_midpoint: number | null;
  logo?: string | null;   // /logos/<slug>.webp?v=…, see lib/logos.ts
};

// "Scale AI" / "scale-ai" / "Scále.ai" -> "scale ai"
export function normName(s: string): string {
  return s
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const compact = (s: string) => s.replace(/ /g, "");

// Rank: exact name > name starts with query > a word starts with query >
// query appears anywhere. Ties: more open jobs first, then name.
export function matchCompanies<T extends { slug: string; name: string; open_jobs: number }>(
  list: readonly T[], query: string, limit = 6,
): T[] {
  const q = normName(query);
  if (!q) return [];
  const qc = compact(q);
  const scored: { c: T; score: number }[] = [];
  for (const c of list) {
    const n = normName(c.name);
    const nc = compact(n);
    let score = 0;
    if (n === q || nc === qc || c.slug === qc) score = 4;
    else if (n.startsWith(q) || nc.startsWith(qc)) score = 3;
    else if (n.split(" ").some((w) => w.startsWith(q))) score = 2;
    else if (qc.length >= 3 && nc.includes(qc)) score = 1;
    if (score) scored.push({ c, score });
  }
  scored.sort((a, b) => b.score - a.score || b.c.open_jobs - a.c.open_jobs || a.c.name.localeCompare(b.c.name));
  return scored.slice(0, limit).map((s) => s.c);
}

// One company whose name is exactly the query (case/punctuation-insensitive).
export function exactCompany<T extends { slug: string; name: string }>(list: readonly T[], query: string): T | null {
  const q = normName(query);
  if (!q) return null;
  const qc = compact(q);
  const hits = list.filter((c) => normName(c.name) === q || compact(normName(c.name)) === qc || c.slug === qc);
  return hits.length === 1 ? hits[0] : null;
}

// Should the search bar treat this input as a link? (Otherwise: a company name.)
// "https://…", "jobs.lever.co/…", "boards.greenhouse.io/x" -> link; "Scale AI",
// "rogo", "notion.so" -> name. A bare domain without a path counts as a name,
// so "Scale.ai" finds Scale AI instead of "can't read this kind of link".
export function looksLikeLink(input: string): boolean {
  const t = input.trim();
  if (/https?:\/\//i.test(t)) return true;
  if (/\s/.test(t)) return false;
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+\/\S/i.test(t);
}
