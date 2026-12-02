import { getSitemapCompanies, getSitemapJobs } from "@/lib/db";
import { SITE_URL } from "@/lib/site";
import { urlset, xml } from "@/lib/sitemap";

// /sitemaps/companies.xml and /sitemaps/jobs-<n>.xml (listed in /sitemap.xml).
export async function GET(_req: Request, ctx: RouteContext<"/sitemaps/[file]">) {
  const { file } = await ctx.params;
  if (file === "companies.xml") {
    const rows = await getSitemapCompanies();
    return xml(urlset([
      { loc: `${SITE_URL}/` },
      { loc: `${SITE_URL}/companies` },
      { loc: `${SITE_URL}/jobs` },
      { loc: `${SITE_URL}/state-of-hiring` },
      { loc: `${SITE_URL}/lists` },
      { loc: `${SITE_URL}/pricing` },
      { loc: `${SITE_URL}/about` },
      { loc: `${SITE_URL}/data` },
      { loc: `${SITE_URL}/roadmap` },
      { loc: `${SITE_URL}/privacy` },
      { loc: `${SITE_URL}/terms` },
      ...rows.map((r) => ({ loc: `${SITE_URL}/companies/${r.slug}`, lastmod: r.lastmod })),
    ]));
  }
  const m = /^jobs-(\d{1,4})\.xml$/.exec(file);
  if (!m) return new Response("Not found", { status: 404 });
  const rows = await getSitemapJobs(Number(m[1]));
  return xml(urlset(rows.map((r) => ({ loc: `${SITE_URL}/jobs/${r.job_id}`, lastmod: r.lastmod }))));
}
