import type { Metadata } from "next";
import { shareMeta } from "@/lib/share";
import { getCompanies } from "@/lib/db";
import { logoSrc } from "@/lib/logos";
import { fmtCompaniesAtLeast } from "@/lib/format";
import CompanyTable from "./company-table";

const TITLE = "Companies we track";
const DESCRIPTION =
  "Every company whose public job board we check daily: open jobs, how many list pay, how long roles stay open, reposts.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/companies" },
  ...shareMeta(TITLE, DESCRIPTION, "/companies"),
};

// No <Suspense>: a failed query returns a 500 (not cached) instead of a cached empty page.
export default async function CompaniesPage() {
  const companies = await getCompanies();
  const rows = companies.map((c) => ({
    slug: c.slug,
    name: c.name,
    logo: logoSrc(c.slug),
    open_jobs: c.open_jobs,
    pct_open_with_pay: c.pct_open_with_pay,
    median_open_age_days: c.median_open_age_days,
    open_90_plus_days: c.open_90_plus_days,
    new_last_30d: c.new_last_30d,
    closed_last_30d: c.closed_last_30d,
    reposts_last_90d: c.reposts_last_90d,
  }));
  const totalOpen = companies.reduce((s, c) => s + c.open_jobs, 0);
  return (
    <>
      <div className="page-head">
        <h1>Companies we track</h1>
        <p className="meta">
          {fmtCompaniesAtLeast(companies.length)} companies · {(Math.floor(totalOpen / 100) / 10).toFixed(1)}K open jobs <span className="live-dot" aria-hidden="true" />
        </p>
      </div>
      <CompanyTable rows={rows} />
    </>
  );
}
