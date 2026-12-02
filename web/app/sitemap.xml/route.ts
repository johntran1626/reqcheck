import { getMaxJobId, SITEMAP_JOB_IDS } from "@/lib/db";
import { SITE_URL } from "@/lib/site";
import { sitemapindex, xml } from "@/lib/sitemap";

// Sitemap index: companies + one file per job id range (open jobs only; closed
// postings stay reachable through "Other postings of this role" links).
export async function GET() {
  const chunks = Math.ceil((await getMaxJobId()) / SITEMAP_JOB_IDS);
  const locs = [`${SITE_URL}/sitemaps/companies.xml`];
  for (let k = 0; k < chunks; k++) locs.push(`${SITE_URL}/sitemaps/jobs-${k}.xml`);
  return xml(sitemapindex(locs));
}
