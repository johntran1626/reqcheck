import type { Metadata } from "next";
import { shareMeta } from "@/lib/share";
import { getCompanies, getCompanySparks } from "@/lib/db";
import { logoSrc } from "@/lib/logos";
import { fmtK } from "@/lib/format";
import { AtsName } from "../ui/inline-logo";
import { turnstileSiteKey } from "@/lib/turnstile";
import { CompanyGrid } from "./company-grid";
import { RequestCompany } from "./request-company";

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
  const [companies, sparks, siteKey] = await Promise.all([getCompanies(), getCompanySparks(), turnstileSiteKey()]);
  const rows = companies.map((c) => ({
    slug: c.slug,
    name: c.name,
    logo: logoSrc(c.slug),
    open_jobs: c.open_jobs,
    pct_open_with_pay: c.pct_open_with_pay,
    median_open_age_days: c.median_open_age_days,
    new_last_30d: c.new_last_30d,
    closed_last_30d: c.closed_last_30d,
    spark: sparks.get(c.slug) ?? null,
  }));
  return (
    <section className="cg-page">
      <div className="cg-head">
        <div className="cg-intro">
          <h1 className="page-title" style={{ whiteSpace: "nowrap", fontSize: "clamp(26px, 3.4vw, 40px)" }}>{fmtK(companies.length)} companies, checked every day</h1>
          <p className="section-lede">
            Venture-backed tech companies and the biggest names in tech, from their public job boards on{" "}
            <AtsName provider="greenhouse" />, <AtsName provider="lever" /> and <AtsName provider="ashby" />.
          </p>
        </div>
        <RequestCompany siteKey={siteKey} />
      </div>
      <CompanyGrid rows={rows} siteKey={siteKey} />
    </section>
  );
}
