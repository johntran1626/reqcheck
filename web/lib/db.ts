// Server-only database access. The site logs in as `web_reader`, which can only
// call the functions in the `web` schema (see ../schema_web.sql). Never import
// this from a client component.
import "server-only";
import { cache } from "react";
import { connection } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { Client, type ClientConfig } from "pg";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { PAGE_SIZE, type Filters, type Search } from "./search";
import { searchCall } from "./search-call";
import type { Provider } from "./check-url";
import type { CompanyIndexEntry } from "./company-match";
import { logoSrc } from "./logos";

// Where to connect:
// - Local `next dev`: DATABASE_URL from .env.local (Supabase transaction pooler,
//   TLS without cert verification; see README).
// - Cloudflare Worker: the HYPERDRIVE binding (wrangler.jsonc). Hyperdrive does
//   the TLS to Supabase and pools connections, so no ssl options here.
async function clientConfig(): Promise<ClientConfig> {
  const url = process.env.DATABASE_URL;
  // sslmode=disable: a local Docker Postgres (no TLS) for testing SQL changes
  // before they are applied to Supabase.
  if (url) return { connectionString: url, ssl: /[?&]sslmode=disable\b/.test(url) ? false : { rejectUnauthorized: false } };
  const { env } = await getCloudflareContext({ async: true });
  const hd = (env as { HYPERDRIVE?: { connectionString: string } }).HYPERDRIVE;
  if (!hd) throw new Error("No database: set DATABASE_URL or bind HYPERDRIVE");
  return { connectionString: hd.connectionString };
}

// One short-lived connection per query. Cloudflare Workers cannot reuse a
// socket across requests; Hyperdrive (prod) and the Supabase transaction pooler
// (dev) make that cheap. pg sends unnamed statements unless given a name, which
// transaction pooling requires.
async function query<T>(text: string, values: unknown[] = []): Promise<T[]> {
  await connection(); // request-time only: never query during the build
  const client = new Client({ ...(await clientConfig()), connectionTimeoutMillis: 10_000 });
  await client.connect();
  try {
    const res = await client.query(text, values);
    return res.rows as T[];
  } finally {
    await client.end().catch(() => {});
  }
}

export type CompanyRow = {
  slug: string;
  name: string;
  open_jobs: number;
  pct_open_with_pay: number | null;
  median_open_age_days: number | null;
  open_90_plus_days: number;
  new_last_30d: number;
  closed_last_30d: number;
  reposts_last_90d: number;
  tracking_since: string | null;
  last_success_at: string | null;
};

export type Company = {
  slug: string;
  name: string;
  ats_provider: string;
  // absent until schema_web.sql with the board token is applied
  ats_board_token?: string;
  is_active: boolean;
  last_success_at: string | null;
  tracking_since: string | null;
  stats: {
    open_jobs: number;
    open_jobs_enriched: number;
    pct_open_with_pay: number | null;
    median_open_age_days: number | null;
    open_90_plus_days: number;
    open_with_3plus_facts: number;
    median_usd_annual_pay_midpoint: number | null;
    new_last_30d: number;
    closed_last_30d: number;
    reposts_last_90d: number;
    // absent until schema_web.sql with change facts is applied
    changes_last_90d?: Record<string, number>;
  } | null;
  departments: { department: string; open_jobs: number }[];
  // open, enriched postings by level (ladder order, "unknown" last);
  // median is null below 3 postings with USD pay
  pay_by_level?: { level: string; open_jobs: number; with_usd_pay: number; median_usd_annual_midpoint: number | null }[];
  work_model?: { remote: number; hybrid: number; onsite: number; unknown: number };
  weekly: { week: string; new: number; closed: number; changed: number }[];
};

export type JobRow = {
  job_id: string;
  company_slug: string;
  company: string;
  title: string;
  location: string | null;
  department: string | null;
  is_open: boolean;
  posted_at: string | null;
  posting_age_days: number | null;
  seniority: string | null;
  work_model: string | null;
  pay_currency: string | null;
  pay_min_annual: number | null;
  pay_max_annual: number | null;
  facts: string[] | null;
  total_count: number;
};

// bigint/numeric arrive as strings from pg; convert the ones we do math on.
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

// Newest successful board check of any active company = when the daily scrape
// last worked. For /status (uptime monitor). Reuses web.companies(): no extra
// SQL function needed; ~0.2 s, and worker.ts edge-caches the 200 for an hour.
export async function getLastBoardCheck(): Promise<string | null> {
  const [row] = await query<{ t: Date | string | null }>("select max(last_success_at) as t from web.companies()");
  const t = row?.t ?? null;
  return t === null ? null : new Date(t).toISOString();
}

export const getCompanies = cache(async (): Promise<CompanyRow[]> => {
  const rows = await query<Record<string, unknown>>("select * from web.companies()");
  return rows.map((r) => ({
    ...(r as unknown as CompanyRow),
    open_jobs: Number(r.open_jobs),
    pct_open_with_pay: num(r.pct_open_with_pay),
    median_open_age_days: num(r.median_open_age_days),
    open_90_plus_days: Number(r.open_90_plus_days),
    new_last_30d: Number(r.new_last_30d),
    closed_last_30d: Number(r.closed_last_30d),
    reposts_last_90d: Number(r.reposts_last_90d),
  }));
});

// web.company_index(): the search bar's autocomplete list (same companies and
// order as web.companies(), plus median USD pay).
export const getCompanyIndex = cache(async (): Promise<CompanyIndexEntry[]> => {
  const rows = await query<Record<string, unknown>>("select * from web.company_index()");
  return rows.map((r) => ({
    slug: String(r.slug),
    name: String(r.name),
    open_jobs: Number(r.open_jobs),
    pct_open_with_pay: num(r.pct_open_with_pay),
    median_open_age_days: num(r.median_open_age_days),
    median_usd_annual_pay_midpoint: num(r.median_usd_annual_pay_midpoint),
    logo: logoSrc(String(r.slug)),
  }));
});

export const getCompany = cache(async (slug: string): Promise<Company | null> => {
  const [row] = await query<{ c: Company | null }>("select web.company($1) as c", [slug]);
  return row?.c ?? null;
});

export const getCompanyJobs = cache(async (slug: string, limit = 50): Promise<JobRow[]> => {
  const rows = await query<Record<string, unknown>>(
    "select * from web.search_jobs(p_company => $1, p_sort => 'newest', p_limit => $2)",
    [slug, limit],
  );
  return rows.map((r) => ({
    ...(r as unknown as JobRow),
    job_id: String(r.job_id),
    posting_age_days: num(r.posting_age_days),
    pay_min_annual: num(r.pay_min_annual),
    pay_max_annual: num(r.pay_max_annual),
    total_count: Number(r.total_count),
  }));
});

// /jobs search. Arguments come only from lib/search.ts parseSearch (whitelisted).
export type SearchRow = JobRow & {
  closed_at: string | null;
  visa_sponsorship: string | null;
  pay_period: string | null;
  postings_in_lineage: number;
  prior_closed_postings: number;
  same_role_count: number; // open postings this row stands for (same company + title)
};

export const searchJobs = cache((s: Search) => runSearch(s, PAGE_SIZE, (s.page - 1) * PAGE_SIZE));

// Same search, any window (web.search_jobs caps p_limit at 100). Used by the CSV export.
export async function runSearch(s: Search, limit: number, offset: number): Promise<{ rows: SearchRow[]; total: number }> {
  const { sql, args } = searchCall(s, limit, offset);
  const rows = await query<Record<string, unknown>>(sql, args);
  return {
    rows: rows.map((r) => ({
      ...(r as unknown as SearchRow),
      job_id: String(r.job_id),
      posting_age_days: num(r.posting_age_days),
      pay_min_annual: num(r.pay_min_annual),
      pay_max_annual: num(r.pay_max_annual),
      postings_in_lineage: Number(r.postings_in_lineage ?? 0),
      prior_closed_postings: Number(r.prior_closed_postings ?? 0),
      total_count: Number(r.total_count),
      same_role_count: Number(r.same_role_count ?? 1),
    })),
    total: rows.length ? Number(rows[0].total_count) : 0,
  };
}

// "In this search, this week" (web.search_week): the last 7 days among the postings
// that match the search. Null until schema_web.sql with web.search_week is applied.
export type SearchWeek = { new: number; closed: number; edited: number; pay_raised: number; pay_lowered: number; pay_changed: number };
export const getSearchWeek = cache(async (s: Search): Promise<SearchWeek | null> => {
  const args: unknown[] = [
    s.q || null, s.location || null, s.work, s.level, s.pay ? true : null, s.visa ? "offered" : null,
    s.exclude.length ? s.exclude : null, s.fresh ? 7 : null, s.old ? 90 : null,
    s.changed ? true : null, s.reposted ? true : null, s.company || null, s.minPay ?? null,
  ];
  try {
    const rows = await query<Record<string, unknown>>(
      `select * from web.search_week(
         p_q => $1, p_location => $2, p_work_model => $3, p_seniority => $4, p_has_pay => $5, p_visa => $6,
         p_exclude_companies => $7, p_max_age_days => $8, p_min_age_days => $9, p_changed => $10,
         p_reposted => $11, p_company => $12, p_min_pay => $13)`, args);
    const r = rows[0];
    if (!r) return null;
    return {
      new: Number(r.new_count), closed: Number(r.closed_count), edited: Number(r.edited_count),
      pay_raised: Number(r.pay_raised), pay_lowered: Number(r.pay_lowered), pay_changed: Number(r.pay_changed),
    };
  } catch (e) {
    console.error("search_week failed", e);
    return null;
  }
});

// New postings per week, last 12 weeks, per company slug (web.company_sparks); null
// entries = before we tracked it. Empty until schema_web.sql with it is applied.
export const getCompanySparks = cache(async (): Promise<Map<string, (number | null)[]>> => {
  const out = new Map<string, (number | null)[]>();
  try {
    for (const r of await query<{ slug: string; weeks: (number | null)[] }>("select * from web.company_sparks()")) out.set(r.slug, r.weeks);
  } catch (e) {
    unstable_rethrow(e); // Next's build-time "dynamic route" signal is not a failure
    console.error("company_sparks failed", e);
  }
  return out;
});

// What changed after going live, for the rows of one result page (web.job_list_changes).
export type ListChanges = {
  edits: number;                 // versions with at least one change
  facts: string[];               // distinct change facts: title_changed, pay_lowered, ...
  pay_from: PayRange | null;     // pay before the first real pay change
  pay_dir: string | null;        // latest pay fact
};

// Empty until schema_web.sql with web.job_list_changes is applied (rows then show no change chips).
export async function getListChanges(ids: string[]): Promise<Map<string, ListChanges>> {
  const out = new Map<string, ListChanges>();
  if (!ids.length) return out;
  try {
    const rows = await query<Record<string, unknown>>(
      "select * from web.job_list_changes($1::bigint[])", [ids]);
    for (const r of rows) {
      out.set(String(r.job_id), {
        edits: Number(r.edits ?? 0),
        facts: (r.facts as string[] | null) ?? [],
        pay_from: (r.pay_from as PayRange | null) ?? null,
        pay_dir: (r.pay_dir as string | null) ?? null,
      });
    }
  } catch (e) {
    console.error("job_list_changes failed", e);
  }
  return out;
}

// Open postings with several different changes after going live, shuffled per
// week (web.demo_job_ids), for the home page's weekly chat demo. Read-only.
export async function getDemoJobIds(week: number, limit: number): Promise<string[]> {
  const rows = await query<{ id: string | number }>("select web.demo_job_ids($1::int, $2::int) as id", [week, limit]);
  return rows.map((r) => String(r.id));
}

// web.state_of_hiring(): dataset-wide numbers over open jobs.
export type StateOfHiring = {
  as_of: string | null;
  tracking_since: string | null;
  companies_tracked: number;
  companies_hiring: number;
  open_jobs: number;
  open_jobs_enriched: number;
  pct_with_pay: number | null;
  median_open_age_days: number | null;
  pct_open_90_plus_days: number | null;
  pct_reposted: number | null;
  new_last_30d: number;
  closed_last_30d: number;
  edited_postings?: number; // absent until the matching schema_web.sql is applied
  // Skills named by open postings, most companies first; absent until the skills SQL is applied.
  top_skills?: { skill: string; companies: number; postings: number }[];
  skills_companies_total?: number | null;
  work_model: Record<string, number> | null;
  seniority: Record<string, number> | null;
  visa_sponsorship: Record<string, number> | null;
  usd_pay_by_seniority: { seniority: string; jobs: number; median_annual_midpoint: number }[];
  top_companies: { slug: string; name: string; open_jobs: number }[];
};

export const getStateOfHiring = cache(async (): Promise<StateOfHiring | null> => {
  const [row] = await query<{ s: StateOfHiring | null }>("select web.state_of_hiring() as s");
  return row?.s ?? null;
});

// web.job(): one posting with its facts, version history and same-role postings.
export type PayRange = { min: number | null; max: number | null; currency: string | null; period: string | null };
export type YearsRange = { min: number | null; max: number | null };
export type FromTo<T> = { from: T | null; to: T | null };

export type JobVersion = {
  version: number;
  captured_at: string;
  title: string;
  location: string | null;
  department: string | null;
  employment_type: string | null;
  workplace_type: string | null;
  compensation: string | null;
  description_chars: number | null;
  facts?: string[];                // change facts vs the previous version
  fact_details?: {
    title?: FromTo<string>;
    location?: FromTo<string>;
    department?: FromTo<string>;
    employment_type?: FromTo<string>;
    workplace_type?: FromTo<string>;
    pay?: FromTo<PayRange> & { from_all?: PayRange[]; to_all?: PayRange[]; text_unchanged: boolean };
    years?: FromTo<YearsRange> & { text_unchanged: boolean };
    description?: { chars_from: number; chars_to: number; paragraphs_added: number; paragraphs_removed: number };
  };
  changed: string[] | null;        // raw field names that differ (fallback)
};

export type Job = {
  job_id: number;
  title: string;
  // ats_provider / tracking_since: absent before schema_web.sql with the check box
  company: { slug: string; name: string; ats_provider?: string; tracking_since?: string | null };
  // Open postings only: age compared with the other open postings we track.
  context?: {
    open_jobs: number;
    pct_open_longer_than: number | null;
    company_open_jobs: number;
    company_pct_open_longer_than: number | null;
    company_median_open_age_days: number | null;
  } | null;
  location: string | null;
  department: string | null;
  employment_type: string | null;
  url: string | null;
  is_open: boolean;
  posted_at: string | null;
  first_seen_at: string;
  closed_at: string | null;
  is_initial_load: boolean;
  posting_age_days: number | null;
  facts: string[] | null;
  change_facts?: string[] | null;
  counts: {
    versions: number;
    reopened: number;
    publish_date_bumped: number;
    postings_in_lineage: number;
    prior_closed_postings: number;
    last_prior_closed_at: string | null;
    duplicate_open_postings: number;
    lineage_started_at: string | null;
    lineage_age_days: number | null;
  };
  pay: {
    has_pay: boolean;
    ats_text: string | null;
    currency: string | null;
    period: string | null;
    min_annual: number | null;
    max_annual: number | null;
  };
  is_enriched: boolean;
  seniority: string | null;
  work_model: string | null;
  years_experience: (YearsRange & { evidence?: string }) | null;
  visa_sponsorship: { status?: string } | null;
  has_equity: boolean | null;
  skills?: { name: string; level?: string }[];
  history: JobVersion[];
  lineage: { job_id: number; title: string; location: string | null; first_seen_at: string; closed_at: string | null; is_open: boolean }[];
};

export const getJob = cache(async (id: string): Promise<Job | null> => {
  if (!/^[1-9]\d{0,17}$/.test(id)) return null; // not a job id -> 404, no query
  const [row] = await query<{ j: Job | null }>("select web.job($1::bigint) as j", [id]);
  return row?.j ?? null;
});

// web.job_peers(): medians for open postings of the same role family and level (null below 5 peers).
// Null too until the SQL is applied, so the page works before and after.
export type JobPeers = { family: string; pay_median?: number; pay_n?: number; currency?: string | null; years_median?: number; years_n?: number };
export const getJobPeers = cache(async (id: string): Promise<JobPeers | null> => {
  if (!/^[1-9]\d{0,17}$/.test(id)) return null;
  try {
    const [row] = await query<{ p: JobPeers | null }>("select web.job_peers($1::bigint) as p", [id]);
    return row?.p ?? null;
  } catch {
    return null;
  }
});

// "Check a job posting" (web.find_job): arguments come only from lib/check-url.ts.
export type CheckCompany = {
  slug: string;
  name: string;
  ats_provider: string;
  is_active: boolean;
  last_success_at: string | null;
  tracking_since: string | null;
};
export type FindJobResult =
  | { status: "found" | "pending"; job_id: number; first_seen_at: string; company: CheckCompany }
  | { status: "not_on_board" | "board"; company: CheckCompany }
  | { status: "not_tracked" | "unknown" | "bad_input" };

export const findJob = cache(async (provider: Provider, token: string | null, jobId: string | null): Promise<FindJobResult> => {
  const [row] = await query<{ r: FindJobResult }>("select web.find_job($1, $2, $3) as r", [provider, token, jobId]);
  return row.r;
});

// "Request this company" (web.request_tracking). Caller checks Turnstile first.
export async function requestTracking(provider: Provider, token: string): Promise<{ ok: boolean; already_tracked: boolean }> {
  const [row] = await query<{ r: { ok: boolean; already_tracked: boolean } }>(
    "select web.request_tracking($1, $2) as r", [provider, token]);
  return row.r;
}

// Accounts (schema_auth.sql). The user id comes from a session the Worker has
// already verified with Supabase (lib/auth.ts); web_reader is Worker-only.
// Account, billing, team, API and alert queries are not part of this copy.

// Sitemaps. Job sitemaps cover fixed id ranges of SITEMAP_JOB_IDS ids each, so
// a file's URL list stays stable and small (Worker CPU limits) as jobs grow.
export const SITEMAP_JOB_IDS = 5000;

export async function getSitemapCompanies(): Promise<{ slug: string; lastmod: string | null }[]> {
  const rows = await query<{ slug: string; lastmod: Date | null }>("select slug, lastmod from web.sitemap_companies()");
  return rows.map((r) => ({ slug: r.slug, lastmod: r.lastmod ? r.lastmod.toISOString() : null }));
}

// Highest job id, walking web.sitemap_jobs() 50k rows at a time.
export async function getMaxJobId(): Promise<number> {
  const [row] = await query<{ max_id: string | null }>(`
    with recursive r(after) as (
      select 0::bigint
      union all
      select (select max(job_id) from web.sitemap_jobs(r.after, 50000)) from r where r.after is not null
    )
    select max(after) as max_id from r`);
  return Number(row?.max_id ?? 0);
}

// Open jobs with ids in (chunk * SITEMAP_JOB_IDS, (chunk + 1) * SITEMAP_JOB_IDS].
export async function getSitemapJobs(chunk: number): Promise<{ job_id: string; lastmod: string | null }[]> {
  const after = chunk * SITEMAP_JOB_IDS;
  const rows = await query<{ job_id: string; lastmod: Date | null }>(
    "select job_id, lastmod from web.sitemap_jobs($1, $2) where is_open and job_id <= $3",
    [after, SITEMAP_JOB_IDS, after + SITEMAP_JOB_IDS],
  );
  return rows.map((r) => ({ job_id: String(r.job_id), lastmod: r.lastmod ? r.lastmod.toISOString() : null }));
}

// web.week_totals() / web.weekly_series(): public weekly numbers (schema_weekly.sql).
// Both return null until that SQL is applied, so the pages simply leave the numbers out.
export type WeekTotals = { new_count: number; closed_count: number; edited_count: number };
export const getWeekTotals = cache(async (): Promise<WeekTotals | null> => {
  try {
    const [r] = await query<Record<string, unknown>>("select * from web.week_totals()");
    return r ? { new_count: Number(r.new_count), closed_count: Number(r.closed_count), edited_count: Number(r.edited_count) } : null;
  } catch {
    return null;
  }
});

export type WeekRow = { week_start: string; opened: number; closed: number; edited: number };
export const getWeeklySeries = cache(async (): Promise<{ weeks: WeekRow[]; tracking_start: string | null }> => {
  try {
    const rows = await query<Record<string, unknown>>("select week_start::text, opened, closed, edited, tracking_start::text from web.weekly_series(12)");
    return {
      weeks: rows.map((r) => ({ week_start: String(r.week_start), opened: Number(r.opened), closed: Number(r.closed), edited: Number(r.edited) })),
      tracking_start: rows[0]?.tracking_start ? String(rows[0].tracking_start) : null,
    };
  } catch {
    return { weeks: [], tracking_start: null };
  }
});
