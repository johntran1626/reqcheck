// Plain XML builders for /sitemap.xml (index) and /sitemaps/*.xml.
// URLs here contain only [a-z0-9/-] (slugs, numeric ids), so no escaping needed.
export const xml = (body: string) =>
  new Response(`<?xml version="1.0" encoding="UTF-8"?>\n${body}\n`, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });

export const urlset = (urls: { loc: string; lastmod?: string | null }[]) =>
  `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((u) => `<url><loc>${u.loc}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ""}</url>`)
    .join("\n")}\n</urlset>`;

export const sitemapindex = (locs: string[]) =>
  `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${locs
    .map((l) => `<sitemap><loc>${l}</loc></sitemap>`)
    .join("\n")}\n</sitemapindex>`;
