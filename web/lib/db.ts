// Server-only database access. The site logs in as `web_reader`, which can only
// call the functions in the `web` schema (see ../schema_web.sql). Never import
// this from a client component.
import "server-only";
import { cache } from "react";
import { connection } from "next/server";
import { Client, type ClientConfig } from "pg";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { PAGE_SIZE, type Search } from "./search";
import type { Provider } from "./check-url";
import type { WaitlistInput } from "./waitlist";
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
};

export const searchJobs = cache(async (s: Search): Promise<{ rows: SearchRow[]; total: number }> => {
  const rows = await query<Record<string, unknown>>(
    `select * from web.search_jobs(
       p_q => $1, p_location => $2, p_work_model => $3, p_seniority => $4,
       p_has_pay => $5, p_visa => $6, p_include_closed => $7, p_sort => $8,
       p_limit => $9, p_offset => $10, p_exclude_companies => $11, p_max_age_days => $12, p_min_age_days => $13,
       p_changed => $14, p_reposted => $15)`,
    [
      s.q || null, s.location || null, s.work, s.level,
      s.pay ? true : null, s.visa ? "offered" : null, false, s.sort,
      PAGE_SIZE, (s.page - 1) * PAGE_SIZE, s.exclude.length ? s.exclude : null,
      s.fresh ? 7 : null, s.old ? 90 : null, null, s.reposted ? true : null,
    ],
  );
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
    })),
    total: rows.length ? Number(rows[0].total_count) : 0,
  };
});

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
    pay?: FromTo<PayRange> & { text_unchanged: boolean };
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

// Waitlist (/pricing). Always {"ok": true}, new or repeat email alike.
export async function joinWaitlist(w: WaitlistInput): Promise<void> {
  await query("select web.join_waitlist($1, $2, $3, $4, $5, $6, $7)",
    [w.email, w.name, w.company, w.role, w.plan, w.useCase, "pricing"]);
}

// Accounts (schema_auth.sql). The user id comes from a session the Worker has
// already verified with Supabase (lib/auth.ts); web_reader is Worker-only.
export async function getProfile(userId: string): Promise<string | null> {
  const [row] = await query<{ u: string | null }>("select web.get_profile($1::uuid) as u", [userId]);
  return row?.u ?? null;
}

export type SetUsernameResult =
  | { ok: true; username: string }
  | { ok: false; error: "invalid" | "reserved" | "company" | "taken" | "no_user" }
  | { ok: false; error: "too_soon"; available_at: string };

export async function setUsername(userId: string, username: string): Promise<SetUsernameResult> {
  const [row] = await query<{ r: SetUsernameResult }>("select web.set_username($1::uuid, $2) as r", [userId, username]);
  return row.r;
}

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
