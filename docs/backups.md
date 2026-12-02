# Backups

Two layers:

1. **Supabase (Pro)** — daily automatic backups, kept 7 days. Restore from the
   Supabase dashboard → Database → Backups. Covers "something broke yesterday".
2. **Weekly off-site copy** — `.github/workflows/backup.yml`, Sundays 15:47 UTC
   (or Actions → backup → Run workflow). `backup_export.py` writes one gzip'd
   NDJSON file per table plus `manifest.json` (row counts, max ids, sha256) and
   uploads them to Cloudflare R2, bucket `reqcheck-backups`, under
   `weekly/YYYY-MM-DD/`. A lifecycle rule deletes objects after 60 days (~8
   copies). Covers "something bad went unnoticed for more than a week" and
   "Supabase account lost".

Tables in the copy: `companies`, `scrape_runs`, `jobs`, `job_versions`,
`job_enrichments`, `scrape_events`, `waitlist_signups` (contains emails —
the bucket is private). Not copied because they are derivable:
`job_text_flags` (`fill_job_text_flags()`), signal views and materialized views
(`refresh_signals()`).

Size on 2026-11-28: 86 MB compressed (60.9k job versions), ~4 min to export.

Secrets (GitHub → Settings → Secrets → Actions): `R2_ACCESS_KEY_ID`,
`R2_SECRET_ACCESS_KEY`, `R2_ENDPOINT` (an R2 *account* API token, Object Read
& Write, scoped to the one bucket), plus the existing Supabase ones.

## Restore

`backup_restore.py` restores a backup folder into an EMPTY Postgres and checks
it: sha256 of every file vs `manifest.json`, row counts, every link the foreign
keys guarantee (loaded with triggers/FK checks off because jobs and
job_versions reference each other), then (`--refresh`) `fill_job_text_flags()`,
`refresh_signals()` and `web.companies()`. Stdlib + the `psql` client.

**Tested monthly**: `.github/workflows/restore-test.yml` (2nd of each month, or
Actions → restore-test → Run workflow) restores the newest R2 backup into a
throwaway postgres:17 and fails if anything is off or the newest backup is
older than 10 days. Local Docker test 2026-11-28 (60.7k jobs): 32 s, all
tables byte-identical to the source.

Real restore:
1. Empty database: Docker `postgres:17`, or a new Supabase project (roles
   already exist there; skip `--init` and apply the four schema files in the
   SQL editor first: schema.sql, schema_phase2.sql, schema_phase3.sql,
   schema_web.sql).
2. Download a backup (needs the R2 keys from the GitHub secrets):
   ```sh
   export AWS_ACCESS_KEY_ID=... AWS_SECRET_ACCESS_KEY=... AWS_DEFAULT_REGION=auto
   aws s3 ls s3://reqcheck-backups/weekly/ --endpoint-url $R2_ENDPOINT
   aws s3 cp s3://reqcheck-backups/weekly/<date>/ restore/ --recursive --endpoint-url $R2_ENDPOINT
   ```
3. Restore:
   ```sh
   python backup_restore.py --dir restore/ --db "postgresql://postgres:<pw>@<host>:5432/postgres" --init --refresh
   ```
4. Point the scraper (`.env`, GitHub secrets) and the site (Hyperdrive origin,
   web_reader password) at the new database.
