# ReqCheck site (`web/`)

The public pages of [getreqcheck.com](https://getreqcheck.com): Next.js 16 (App
Router) on Cloudflare Workers with `@opennextjs/cloudflare`.

This copy is for reading. Account, billing, team, alert, export and API code is
not included, so files that import it won't build. `npm test` runs.

## Database access
Public pages read Postgres as a login role that can only call functions in a
separate schema. In production the Worker connects through Cloudflare Hyperdrive,
because Supabase's pooler certificate is signed by a private CA that the Workers
runtime doesn't trust.

Secrets never go in a `.env*` file in this folder: OpenNext copies those into the
deployed Worker bundle.

## Layout
- `lib/db.ts`: the only database access, one short-lived connection per query
- `lib/format.ts`: number and date formatting, fact labels (facts, never verdicts)
- `lib/history.ts`: turns stored versions into the timeline of changes
- `lib/search.ts`: job search; parameters are whitelisted and every result page is
  a cacheable GET URL
- `lib/check-url.ts`: parses a pasted job link (never fetches it)
- `app/page.tsx`: home page
- `app/jobs/`: job search and job pages
- `app/companies/`: company list, company pages, "request this company"
  (Cloudflare Turnstile)
- `app/state-of-hiring/`: numbers across the whole dataset
- `worker.ts`: Worker entry with the edge page cache and the scrape cron
- `app/robots.ts`, `app/sitemap.xml/`, `app/sitemaps/`: search engine files

Logos are drawn by `../brand/make_logo.py`.
