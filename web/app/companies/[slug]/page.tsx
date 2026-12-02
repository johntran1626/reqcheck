import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { getCompany, getCompanyJobs, type Company, type JobRow } from "@/lib/db";
import { changeCountLabel, fmtDate, fmtInt, fmtMoney, fmtPct, fmtShortDate } from "@/lib/format";
import { factKind, type EventKind } from "@/lib/history";
import { LEVEL_LABELS } from "@/lib/search";
import { CORRECTIONS_EMAIL } from "@/lib/site";
import { companyShareText, shareMeta } from "@/lib/share";
import { CoMark } from "../../co-mark";
import { AtsName } from "../../ui/inline-logo";
import { JobLine, days } from "../../ui/job-row";
import { Tag } from "../../ui/marker";
import { FollowButton } from "../../ui/follow-button";
import { AUTH_ENABLED } from "@/lib/auth-config";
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

// web.company stats.changes_last_90d keys, in display order (labels in lib/format.ts)
const CHANGE_COUNTS = [
  "pay_added", "pay_raised", "pay_lowered", "pay_removed", "title_changed",
  "years_changed", "seniority_raised", "seniority_lowered",
] as const;
// The company's own page on its job board.
const BOARD_URL: Record<string, (token: string) => string> = {
  greenhouse: (t) => `https://job-boards.greenhouse.io/${t}`,
  lever: (t) => `https://jobs.lever.co/${t}`,
  ashby: (t) => `https://jobs.ashbyhq.com/${t}`,
  gem: (t) => `https://jobs.gem.com/${t}`,
  workable: (t) => `https://apply.workable.com/${t}`,
  recruitee: (t) => `https://${t}.recruitee.com`,
};
const WORK = [["remote", "Remote", "#2C2D32"], ["hybrid", "Hybrid", "#FFD93D"], ["onsite", "Onsite", "#DDD6C3"]] as const;

// No <Suspense> here: the page waits for its data so an unknown slug returns a
// real 404 status (a streamed notFound() would already have sent 200).
export default async function CompanyPage({ params }: PageProps<"/companies/[slug]">) {
  const { slug } = await params;
  const [c, jobs] = await Promise.all([getCompany(slug), getCompanyJobs(slug)]);
  if (!c) notFound();
  const s = c.stats;
  const total = jobs[0]?.total_count ?? 0;
  const changes = s?.changes_last_90d;
  // The card says "this month". Reposts and edits are 90-day counts, so label
  // them once we have tracked long enough for the two to differ.
  const trackedDays = c.tracking_since && c.last_success_at
    ? (Date.parse(c.last_success_at) - Date.parse(c.tracking_since)) / 86_400_000
    : Infinity;
  const older = trackedDays > 30 ? "last 90 days" : undefined;
  const boardUrl = c.ats_board_token && BOARD_URL[c.ats_provider]?.(encodeURIComponent(c.ats_board_token));
  const subject = encodeURIComponent(`Correction: ${c.name}`);

  return (
    <>
      <section className="co-hero bleed">
        <div className="co-hero-in">
          <nav aria-label="Breadcrumb" className="crumb crumb-dark">
            <Link href="/companies">Companies</Link><span aria-hidden="true">/</span><span aria-current="page">{c.name}</span>
          </nav>
          <div className="co-hero-head">
            <div className="co-hero-who">
              <CoMark name={c.name} src={logoSrc(c.slug)} className="co-logo co-logo-76" />
              <div className="co-hero-names">
                <h1 className="co-h1">{c.name}</h1>
                <span className="co-hero-sub">
                  Job board on{" "}
                  {boardUrl
                    ? (
                      <a href={boardUrl} target="_blank" rel="noopener noreferrer" className="ext-link">
                        <AtsName provider={c.ats_provider} />
                        <svg className="ext-icon" viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
                        </svg>
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    )
                    : <AtsName provider={c.ats_provider} />}
                  {c.last_success_at && <> · Updated {fmtDate(c.last_success_at)}</>}
                  {!c.is_active && " · no longer tracked"}
                </span>
              </div>
            </div>
            <div className="btn-row head-actions">
              {AUTH_ENABLED && c.is_active && <FollowButton kind="company" id={c.slug} label="Follow" className="btn-ghost" size="sm" />}
              {total > 0 && (
                <Link href={`/jobs?company=${c.slug}`} prefetch={false} className="arrow-link co-all">
                  See all {fmtInt(total)} open jobs<span className="arrow" aria-hidden="true">→</span>
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="co-grid">
        {s && (
          <div className="card co-card">
            <h2 className="h-card">What changed this month</h2>
            <ul className="co-changes">
              <ChangeLine kind="post" n={s.new_last_30d} label={s.new_last_30d === 1 ? "new posting" : "new postings"} />
              <ChangeLine kind="close" n={s.closed_last_30d} label="closed" />
              <ChangeLine kind="repost" n={s.reposts_last_90d} label="reposted" when={older} />
              {changes && CHANGE_COUNTS.filter((k) => (changes[k] ?? 0) > 0).map((k) => (
                <ChangeLine key={k} kind={factKind(k)} n={changes[k]} label={changeCountLabel(k, changes[k] ?? 0)} when={older} />
              ))}
            </ul>
            {changes && (changes.jobs_changed ?? 0) > 0 && (
              <Link href={`/jobs?company=${c.slug}&changed=1`} prefetch={false} className="arrow-link">
                See the {changes.jobs_changed === 1 ? "1 edited posting" : `${fmtInt(changes.jobs_changed)} edited postings`}<span className="arrow" aria-hidden="true">→</span>
              </Link>
            )}
          </div>
        )}

        {c.weekly.length > 0 && <WeeklyChart weekly={c.weekly} />}

        {c.departments.length > 0 && <Teams departments={c.departments} />}

        <PayAndWork c={c} />
      </section>

      {jobs.length > 0 && (
        <section className="co-jobs">
          <h2 className="h-sub">Newest open jobs</h2>
          <ul className="jlist">
            {jobs.slice(0, 10).map((j) => <JobLine key={j.job_id} j={j} tags={rowTags(j)} showCompany={false} />)}
          </ul>
          {total > 10 && (
            <Link href={`/jobs?company=${c.slug}`} prefetch={false} className="arrow-link">
              See all {fmtInt(total)} open {c.name} jobs<span className="arrow" aria-hidden="true">→</span>
            </Link>
          )}
          {/* A plain link: this page is edge-cached, so it never reads the session. */}
          {AUTH_ENABLED && total > 0 && (
            <p className="fine"><a href={`/account/export/jobs?company=${c.slug}`}>Download {c.name} jobs as CSV</a> (Pro or Team)</p>
          )}
        </section>
      )}

      <p className="fine co-fine">
        Source: {c.name}&apos;s public job board, as of {fmtDate(c.last_success_at)}. Every fact is dated. Long-open
        roles can be ordinary. <a href={`mailto:${CORRECTIONS_EMAIL}?subject=${subject}`}>Report a correction</a>
      </p>
    </>
  );
}

function ChangeLine({ kind, n, label, when }: { kind: EventKind; n: number | undefined; label: string; when?: string }) {
  return (
    <li className="co-change">
      <Tag kind={kind}><span className="co-change-n">{fmtInt(n ?? 0)}</span> {label}</Tag>
      {when && <span className="co-change-when">{when}</span>}
    </li>
  );
}

function rowTags(j: JobRow): ReactNode[] {
  const facts = j.facts ?? [];
  const age = j.posting_age_days === null ? null : Math.floor(j.posting_age_days);
  const t: ReactNode[] = [];
  if (facts.includes("reposted")) t.push(<Tag key="r" kind="repost">Reposted</Tag>);
  if (age !== null && age >= 90) t.push(<Tag key="o" kind="old">Open {days(age)}</Tag>);
  if (age !== null && age < 7) t.push(<Tag key="n" kind="post">New this week</Tag>);
  return t;
}

// Opened (blue) and closed (red) postings per week, the last 8 weeks.
// The series skips weeks with nothing in them: fill those with zeros.
function lastWeeks(weekly: Company["weekly"], n: number, now = Date.now()) {
  const DAY = 86_400_000;
  const monday = Math.floor((now / DAY + 3) / 7) * 7 - 3; // days since epoch, Monday UTC
  const by = new Map(weekly.map((w) => [w.week.slice(0, 10), w]));
  return Array.from({ length: n }, (_, i) => {
    const week = new Date((monday - 7 * (n - 1 - i)) * DAY).toISOString().slice(0, 10);
    return by.get(week) ?? { week, new: 0, closed: 0, changed: 0 };
  });
}

// Round y-axis: 0 up to a multiple of 1, 2 or 5 (x10^n), at most 4 steps.
function axis(peak: number) {
  const raw = Math.max(1, peak) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 5, 10].find((m) => m * mag >= raw)! * mag);
  const n = Math.max(1, Math.ceil(peak / step));
  return { max: n * step, ticks: Array.from({ length: n + 1 }, (_, i) => i * step) };
}

function WeeklyChart({ weekly }: { weekly: Company["weekly"] }) {
  const weeks = lastWeeks(weekly, 8);
  const { max, ticks } = axis(Math.max(...weeks.map((w) => Math.max(w.new, w.closed))));
  const h = (n: number) => `${Math.max(n > 0 ? 2 : 0, (100 * n) / max)}%`;
  return (
    <div className="card co-card">
      <div className="co-card-head">
        <h2 className="h-card">Weekly activity</h2>
        <span className="legend"><span><i className="sw sw-open" />Opened</span><span><i className="sw sw-closed" />Closed</span></span>
      </div>
      <div className="wk-plot">
        <div className="wk-axis" aria-hidden="true">
          {ticks.map((t) => <span key={t} style={{ bottom: `${(100 * t) / max}%` }}>{fmtInt(t)}</span>)}
        </div>
        <div className="wk-chart">
          {ticks.map((t) => <i key={t} className="wk-grid" style={{ bottom: `${(100 * t) / max}%` }} />)}
          {weeks.map((w) => (
            <div key={w.week} className="wk-col" title={`Week of ${fmtShortDate(w.week)}: ${w.new} opened, ${w.closed} closed`}>
              <span className="wk-bar wk-open" style={{ height: h(w.new) }} />
              <span className="wk-bar wk-closed" style={{ height: h(w.closed) }} />
            </div>
          ))}
        </div>
      </div>
      <div className="wk-labels" aria-hidden="true">{weeks.map((w) => <span key={w.week}>{fmtShortDate(w.week)}</span>)}</div>
      <table className="sr-only">
        <caption>Postings opened and closed per week</caption>
        <thead><tr><th>Week of</th><th>Opened</th><th>Closed</th><th>Changed</th></tr></thead>
        <tbody>{weeks.map((w) => <tr key={w.week}><td>{fmtDate(w.week)}</td><td>{w.new}</td><td>{w.closed}</td><td>{w.changed}</td></tr>)}</tbody>
      </table>
      <span className="side-fine">Weeks start on Monday (UTC). Opened = first seen after tracking began; postings already up that day are not counted.</span>
    </div>
  );
}

function Teams({ departments }: { departments: Company["departments"] }) {
  const top = departments.slice(0, 6);
  const rest = departments.slice(6);
  const rows = rest.length ? [...top, { department: `Other (${rest.length} teams)`, open_jobs: rest.reduce((n, d) => n + d.open_jobs, 0) }] : top;
  const max = Math.max(1, ...rows.map((d) => d.open_jobs));
  return (
    <div className="card co-card">
      <h2 className="h-card">Open jobs by team</h2>
      <div className="bars">
        {rows.map((d) => (
          <div key={d.department} className="bar-row">
            <span className="bar-label">{d.department}</span>
            <span className="bar-track"><span className="bar-fill" style={{ width: `${(100 * d.open_jobs) / max}%` }} /></span>
            <span className="bar-n">{fmtInt(d.open_jobs)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function PayAndWork({ c }: { c: Company }) {
  const levels = (c.pay_by_level ?? []).filter((l) => l.open_jobs > 0 && l.median_usd_annual_midpoint !== null);
  const wm = c.work_model;
  const stated = wm ? wm.remote + wm.hybrid + wm.onsite : 0;
  if (levels.length === 0 && stated === 0) return null;
  const max = Math.max(1, ...levels.map((l) => l.median_usd_annual_midpoint ?? 0));
  return (
    <div className="card co-card">
      {levels.length > 0 && (
        <>
          <h2 className="h-card">Listed pay by level</h2>
          <span className="co-card-sub">Median midpoint of US-dollar pay ranges, per year, from postings that list one</span>
          <div className="bars">
            {levels.map((l) => (
              <div key={l.level} className="bar-row">
                <span className="bar-label">{LEVEL_LABELS[l.level] ?? l.level}</span>
                <span className="bar-track"><span className="bar-fill bar-green" style={{ width: `${(100 * (l.median_usd_annual_midpoint ?? 0)) / max}%` }} /></span>
                <span className="bar-n bar-n-wide">{fmtMoney(l.median_usd_annual_midpoint)}</span>
              </div>
            ))}
          </div>
          <span className="side-fine">Only levels where 3 or more postings list US-dollar pay. Level as read from the posting text, so approximate.</span>
        </>
      )}
      {wm && stated > 0 && (
        <div className="wm">
          <span className="wm-title">Work model</span>
          <div className="wm-bar" aria-hidden="true">
            {WORK.map(([k, , color]) => wm[k] > 0 && <span key={k} style={{ width: `${(100 * wm[k]) / stated}%`, background: color }} />)}
          </div>
          <div className="legend">
            {WORK.map(([k, label, color]) => (
              <span key={k}><i className="sw" style={{ background: color }} />{label} {fmtPct((100 * wm[k]) / stated)}</span>
            ))}
          </div>
          <span className="side-fine">
            Of {fmtInt(stated)} open postings that say{wm.unknown > 0 && <>; {fmtInt(wm.unknown)} don&apos;t</>}.
          </span>
        </div>
      )}
    </div>
  );
}
