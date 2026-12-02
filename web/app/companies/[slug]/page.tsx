import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCompany, getCompanyJobs } from "@/lib/db";
import { PROVIDER_LABELS, type Provider } from "@/lib/check-url";
import { changeLabel, fmtDate, fmtInt, fmtMoney, fmtPayRange, fmtPct } from "@/lib/format";
import { LEVEL_LABELS, jobMeta } from "@/lib/search";
import { companyShareText, shareMeta } from "@/lib/share";
import { HBar, Stat, WorkModelCard, workTotal } from "../../cards";
import { CoMark } from "../../co-mark";
import { logoSrc } from "@/lib/logos";

export async function generateMetadata({ params }: PageProps<"/companies/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const c = await getCompany(slug);
  if (!c) return {};
  const title = `${c.name} jobs: how long roles stay open, pay and changes`;
  return {
    title,
    description: `Every job posting on ${c.name}'s career board, checked daily: open roles, how long they stay open, reposts, listed pay and every change.`,
    alternates: { canonical: `/companies/${c.slug}` },
    ...shareMeta(title, companyShareText(c), `/companies/${c.slug}`),
  };
}

// No <Suspense> here: the page waits for its data so an unknown slug returns a
// real 404 status (a streamed notFound() would already have sent 200).
export default async function CompanyPage({ params }: PageProps<"/companies/[slug]">) {
  const { slug } = await params;
  const [c, jobs] = await Promise.all([getCompany(slug), getCompanyJobs(slug)]);
  if (!c) notFound();
  const s = c.stats;
  const total = jobs[0]?.total_count ?? 0;

  const maxDept = Math.max(1, ...c.departments.map((d) => d.open_jobs));
  const changes = s?.changes_last_90d;
  // levels with at least one open posting; bars scale to the highest median
  const levels = (c.pay_by_level ?? []).filter((l) => l.open_jobs > 0);
  const maxMedian = Math.max(1, ...levels.map((l) => l.median_usd_annual_midpoint ?? 0));
  const wmTotal = workTotal(c.work_model);
  // both cards count only postings the LLM has read (is_enriched); new boards
  // lag until the next enrichment run, so say when the totals differ
  const levelTotal = levels.reduce((n, l) => n + l.open_jobs, 0);
  const unread = s ? Math.max(0, s.open_jobs - Math.max(wmTotal, levelTotal)) : 0;
  // "last 30 days" only once we have tracked that long; before, "0 new · last
  // 30 days" would read as a fact about 30 days we did not see.
  const trackedDays = c.tracking_since && c.last_success_at
    ? (Date.parse(c.last_success_at) - Date.parse(c.tracking_since)) / 86_400_000
    : Infinity;
  const span = (days: number) => (trackedDays < days ? `since ${fmtDate(c.tracking_since)}` : `last ${days} days`);

  return (
    <>
      <p className="crumbs"><Link href="/companies">Companies</Link> /</p>
      <div className="co-head">
        <CoMark name={c.name} src={logoSrc(c.slug)} className="initial initial-lg" />
        <div>
          <h1>{c.name}</h1>
          <p className="meta">
            Tracked since {fmtDate(c.tracking_since)} · last checked {fmtDate(c.last_success_at)}
            {PROVIDER_LABELS[c.ats_provider as Provider] && <> · source: {c.name}&apos;s public {PROVIDER_LABELS[c.ats_provider as Provider]} job board</>}
            {!c.is_active && " · no longer tracked"}
          </p>
        </div>
      </div>

      {s && (
        <dl className="stat-cards">
          <Stat label="Open jobs" value={fmtInt(s.open_jobs)} lead />
          <Stat label="List pay" value={fmtPct(s.pct_open_with_pay)} />
          <Stat label="Median pay (USD)" value={fmtMoney(s.median_usd_annual_pay_midpoint)} />
          <Stat label="Median days open" value={fmtInt(s.median_open_age_days)} />
          <Stat label="Open 90+ days" value={fmtInt(s.open_90_plus_days)} />
        </dl>
      )}

      <div className="card-row">
        {s && (
          <section className="soft-card">
            <h2>What changed lately</h2>
            <ul className="pills pills-white">
              <li><b>{fmtInt(s.new_last_30d)}</b> new · {span(30)}</li>
              <li><b>{fmtInt(s.closed_last_30d)}</b> closed · {span(30)}</li>
              <li><b>{fmtInt(s.reposts_last_90d)}</b> reposts · {span(90)}</li>
              {changes && changes.jobs_changed > 0 && <li><b>{fmtInt(changes.jobs_changed)}</b> postings edited · {span(90)}</li>}
            </ul>
            {changes && changes.jobs_changed > 0 && (
              <ul className="pills pills-white">
                {CHANGE_COUNTS.filter((k) => (changes[k] ?? 0) > 0).map((k) => (
                  <li key={k}>{changeLabel(k)} <b>{fmtInt(changes[k])}</b></li>
                ))}
              </ul>
            )}
          </section>
        )}
        {c.departments.length > 0 && (
          <section className="outline-card">
            <h2>Open jobs by team</h2>
            <div className="hbars">
              {c.departments.slice(0, 8).map((d) => (
                <HBar key={d.department} label={d.department} pct={(100 * d.open_jobs) / maxDept} value={fmtInt(d.open_jobs)} />
              ))}
            </div>
            {c.departments.length > 8 && (
              <p className="fine">+ {fmtInt(c.departments.length - 8)} more teams</p>
            )}
          </section>
        )}
      </div>

      {(levels.length > 0 || wmTotal > 0) && (
        <div className="card-row">
          {levels.length > 0 && (
            <section className="outline-card">
              <h2>Pay by level</h2>
              <div className="hbars hbars-wide">
                {levels.map((l) => (
                  <HBar
                    key={l.level}
                    label={<>{LEVEL_LABELS[l.level] ?? l.level} <span className="muted">· {fmtInt(l.open_jobs)} open</span></>}
                    pct={l.median_usd_annual_midpoint === null ? null : (100 * l.median_usd_annual_midpoint) / maxMedian}
                    value={fmtMoney(l.median_usd_annual_midpoint)}
                  />
                ))}
              </div>
              <p className="fine">
                Median of the midpoint of each posting&apos;s USD pay range, per year. — = fewer than 3 postings at
                that level list USD pay. Level as read from the posting text, so approximate.
                {unread > 0 && <> Covers {fmtInt(levelTotal)} of {fmtInt(s?.open_jobs)} open postings; the rest are not read yet.</>}
              </p>
            </section>
          )}
          <WorkModelCard
            counts={c.work_model}
            note={(total) => (
              <>
                Share of {unread > 0 ? <>{fmtInt(total)} of {fmtInt(s?.open_jobs)} open postings (the rest are not read yet)</> : <>{fmtInt(total)} open postings</>},
                as each posting states it.
              </>
            )}
          />
        </div>
      )}

      <section>
        <h2>Newest open jobs {total > jobs.length && <span className="muted">({fmtInt(jobs.length)} of {fmtInt(total)})</span>}</h2>
        <ul className="rows">
          {jobs.map((j) => {
            const pay = fmtPayRange(j.pay_min_annual, j.pay_max_annual, j.pay_currency);
            return (
              <li key={j.job_id}>
                <Link href={`/jobs/${j.job_id}`} prefetch={false} className="row">
                  <span className="row-title">{j.title}</span>
                  <span className="row-meta">{jobMeta(j)}</span>
                  <span className={pay ? "row-pay" : "row-meta"}>{pay ?? (j.facts?.includes("no_pay_listed") ? "No pay listed" : "")}</span>
                  <span className="pill">posted {fmtDate(j.posted_at)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
        {total > jobs.length && (
          <p><Link href={`/jobs?q=${encodeURIComponent(c.name)}`}>Search all {fmtInt(total)} open {c.name} jobs →</Link></p>
        )}
      </section>

      {c.weekly.length > 0 && (
        <section>
          <h2>Weekly activity</h2>
          <div className="table-card table-scroll">
            <table className="compact">
              <thead>
                <tr><th>Week of</th><th className="num">New</th><th className="num">Closed</th><th className="num">Changed</th></tr>
              </thead>
              <tbody>
                {c.weekly.slice().reverse().map((w) => (
                  <tr key={w.week}>
                    <td>{fmtDate(w.week)}</td>
                    <td className="num">{fmtInt(w.new)}</td>
                    <td className="num">{fmtInt(w.closed)}</td>
                    <td className="num">{fmtInt(w.changed)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <p className="fine">
        Numbers from every posting on {c.name}&apos;s public job board, as of {fmtDate(c.last_success_at)}. Long-open
        roles can be ordinary. Facts, not verdicts.
      </p>
    </>
  );
}

// web.company stats.changes_last_90d keys, in display order (labels in lib/format.ts)
const CHANGE_COUNTS = [
  "title_changed", "pay_added", "pay_removed", "pay_raised", "pay_lowered",
  "years_changed", "seniority_raised", "seniority_lowered",
] as const;
