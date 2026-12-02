import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { getCompany, getJob, getJobPeers, type Job } from "@/lib/db";
import { logoSrc } from "@/lib/logos";
import { ATS_NAME, CORRECTIONS_EMAIL } from "@/lib/site";
import { jobShareText, shareMeta } from "@/lib/share";
import { factLabel, fmtAtsValue, fmtDate, fmtInt, fmtMoney, fmtPayRange, fmtShortDate, fmtYears } from "@/lib/format";
import { jobEvents, splitFreeHistoryNow } from "@/lib/history";
import { FREE_HISTORY_CAP } from "@/lib/billing-config";
import { LEVEL_LABELS, WORK_LABELS } from "@/lib/search";
import { CoMark } from "../../co-mark";
import { AtsName, InlineLogo } from "../../ui/inline-logo";
import { HistoryPanel, type PanelEvent } from "./history-panel";
import { FollowButton } from "../../ui/follow-button";
import { AUTH_ENABLED } from "@/lib/auth-config";

export async function generateMetadata({ params }: PageProps<"/jobs/[id]">): Promise<Metadata> {
  const j = await getJob((await params).id);
  if (!j) return {};
  const title = `${j.title} at ${j.company.name}`;
  return {
    title,
    description: `${j.title} at ${j.company.name}: how long it has been open, reposts, pay and every change to the posting.`,
    alternates: { canonical: `/jobs/${j.job_id}` },
    ...shareMeta(title, jobShareText(j), `/jobs/${j.job_id}`),
  };
}

const plural = (n: number, one: string, many = `${one}s`) => `${fmtInt(n)} ${n === 1 ? one : many}`;
const VISA: Record<string, string> = { offered: "Offered", not_offered: "Not offered", not_mentioned: "Not mentioned" };
// Job facts shown elsewhere on the page already (key numbers).
const SHOWN = new Set(["open_90_plus_days", "reposted", "no_pay_listed"]);

// Waits for its data (no <Suspense>) so an unknown id returns a real 404.
export default async function JobPage({ params }: PageProps<"/jobs/[id]">) {
  const j = await getJob((await params).id);
  if (!j) notFound();
  const company = await getCompany(j.company.slug);
  const c = j.company;
  const pay = fmtPayRange(j.pay.min_annual, j.pay.max_annual, j.pay.currency);
  // No range was read from the posting, but the company's board has a pay field: show it as written.
  const atsPay = !pay ? (j.pay.ats_text ?? "").trim().slice(0, 200) || null : null;
  const all = jobEvents(j);
  // Edits older than 30 days are loaded on request for paid plans (history-actions.ts); the page stays cacheable.
  const { shown: events, held } = FREE_HISTORY_CAP ? splitFreeHistoryNow(all) : { shown: all, held: [] };
  const panel: PanelEvent[] = events.map((e) => ({ ...e, when: fmtDate(e.date), whenShort: fmtDate(e.date) }));
  // Start on the newest event that has a before/after; else the newest.
  let start = panel.length - 1;
  for (let k = panel.length - 1; k >= 0; k--) if (panel[k].before !== null && panel[k].after !== null) { start = k; break; }
  const provider = c.ats_provider && ATS_NAME[c.ats_provider] ? c.ats_provider : null;
  const subject = encodeURIComponent(`Correction: ${j.title} at ${c.name} (job ${j.job_id})`);
  const others = j.lineage.filter((p) => p.job_id !== j.job_id).slice().reverse();
  const otherFacts = (j.facts ?? []).filter((f) => !SHOWN.has(f));
  const stats = company?.stats ?? null;
  const peers = await getJobPeers(String(j.job_id));
  // Median of open postings with the same role title and level (same currency for pay); null below 5 peers.
  // Triangle: green up = listed pay above the median, red down = below (range midpoint; none when equal or currencies differ).
  const lo = j.pay.min_annual, hi = j.pay.max_annual;
  const mid = lo !== null && hi !== null ? (lo + hi) / 2 : lo ?? hi;
  const sameCur = !peers?.currency || !j.pay.currency || peers.currency === j.pay.currency;
  const dir = peers?.pay_median && mid !== null && sameCur ? Math.sign(mid - peers.pay_median) : 0;
  const payVs = peers?.pay_median ? (
    <>
      {dir !== 0 && <span className={dir > 0 ? "vs-up" : "vs-down"} aria-label={dir > 0 ? "Above median" : "Below median"}>{dir > 0 ? "▲" : "▼"}</span>}
      Median for this role: {fmtMoney(peers.pay_median, peers.currency ?? "USD")}/yr
    </>
  ) : null;
  const yearsVs = peers?.years_median !== undefined ? `Median for this role: ${peers.years_median}+ years` : null;
  const source = (
    <>Source: {provider ? <AtsName provider={provider} /> : "the company's job board"}</>
  );

  return (
    <>
      <section className="job-top">
        <nav aria-label="Breadcrumb" className="crumb">
          <Link href="/jobs">Jobs</Link><span aria-hidden="true">/</span>
          <Link href={`/companies/${c.slug}`}>{c.name}</Link><span aria-hidden="true">/</span>
          <span aria-current="page">{j.title}</span>
        </nav>
        <div className="job-head">
          <div className="job-who">
            <Link href={`/companies/${c.slug}`} aria-label={c.name} className="job-logo">
              <CoMark name={c.name} src={logoSrc(c.slug)} className="co-logo co-logo-64" />
            </Link>
            <div className="job-names">
              <h1 className="job-h1">{j.title}</h1>
              <span className="job-sub">
                <Link href={`/companies/${c.slug}`} className="job-co">{c.name}</Link>
                {[j.location, j.department, fmtAtsValue(j.employment_type)].filter(Boolean).map((x) => <span key={x}> · {x}</span>)}
              </span>
            </div>
          </div>
          <div className="btn-row head-actions">
            {AUTH_ENABLED && <FollowButton kind="role" id={String(j.job_id)} label="Follow this job" className="btn-yellow" />}
            {j.url && j.is_open && (
              <a className="btn btn-dark btn-lg" href={j.url} rel="nofollow noopener" target="_blank">
                {provider && <InlineLogo src={`/ats/${provider}.png`} />}
                View on {provider ? ATS_NAME[provider] : "the job board"} <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: 6, verticalAlign: "-3px" }}><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><path d="M15 3h6v6" /><path d="M10 14 21 3" /></svg>
              </a>
            )}
          </div>
        </div>
        <KeyNumbers j={j} pay={pay} atsPay={atsPay} payVs={payVs} yearsVs={yearsVs} repostNote={stats && stats.reposts_last_90d > 0 ? <>{fmtInt(stats.reposts_last_90d)} {stats.reposts_last_90d === 1 ? "repost" : "reposts"} at {c.name}<br />in the last 90 days</> : null} />
      </section>

      <section className="job-body">
        <div className="job-main">
          <h2 className="h-sub">Posting history</h2>
          <HistoryPanel events={panel} start={start} source={source} jobId={String(j.job_id)} locked={held.length} />

          {others.length > 0 && (
            <>
              <h2 className="h-sub h-sub-gap">Other postings of this role</h2>
              <ul className="plain-list card">
                {others.map((p) => (
                  <li key={p.job_id}>
                    <Link href={`/jobs/${p.job_id}`} prefetch={false} className="plain-row">
                      <span className="plain-title">{p.title}{p.location && <span className="plain-dim"> · {p.location}</span>}</span>
                      <span className="plain-meta">
                        {p.is_open ? `Open since ${fmtDate(p.first_seen_at)}` : `${fmtShortDate(p.first_seen_at)} – ${fmtDate(p.closed_at)} · closed`}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <aside className="job-side">
          {j.is_enriched && (
            <div className="card side-card">
              <dl className="kv">
                <div><dt>Level</dt><dd>{j.seniority && j.seniority !== "unknown" ? (LEVEL_LABELS[j.seniority] ?? j.seniority) : "Not stated"}</dd></div>
                <div><dt>Work model</dt><dd>{j.work_model && j.work_model !== "unknown" ? (WORK_LABELS[j.work_model] ?? j.work_model) : "Not stated"}</dd></div>
                <div><dt>Visa sponsorship</dt><dd>{VISA[j.visa_sponsorship?.status ?? ""] ?? "Not mentioned"}</dd></div>
                {j.has_equity !== null && <div><dt>Equity</dt><dd>{j.has_equity ? "Mentioned" : "Not mentioned"}</dd></div>}
                {j.skills && j.skills.length > 0 && <div><dt>Skills</dt><dd>{j.skills.slice(0, 6).map((s) => s.name).join(", ")}</dd></div>}
              </dl>
              {otherFacts.length > 0 && (
                <p className="side-body">Also on the posting: {otherFacts.map(factLabel).join(" · ")}.</p>
              )}
              <span className="side-fine">Information can be missing or wrong.<br /><a href={`mailto:${CORRECTIONS_EMAIL}?subject=${subject}`}>Report a correction</a></span>
            </div>
          )}

          {stats && (
            <div className="dark-card">
              <span className="dark-title"><CoMark name={c.name} src={logoSrc(c.slug)} className="co-logo co-logo-30" />{c.name}, last 30 days</span>
              <span className="dark-body">
                {plural(stats.open_jobs, "open job")} · {fmtInt(stats.new_last_30d)} new · {fmtInt(stats.closed_last_30d)} closed
              </span>
              <Link href={`/companies/${c.slug}`} className="dark-link">See the company <span aria-hidden="true">→</span></Link>
            </div>
          )}

          <p className="fine">
            {source}
          </p>
        </aside>
      </section>
    </>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function KeyNumbers({ j, pay, atsPay, payVs, yearsVs, repostNote }: { j: Job; pay: string | null; atsPay: string | null; payVs: ReactNode; yearsVs: string | null; repostNote: ReactNode }) {
  const days = j.posting_age_days === null ? null : Math.floor(j.posting_age_days);
  const prior = j.counts.prior_closed_postings;
  const ctx = j.is_open ? j.context : null;

  let ageNote = j.is_open ? `Since ${fmtDate(j.posted_at ?? j.first_seen_at)}` : `Closed ${fmtDate(j.closed_at)}`;
  if (ctx && ctx.pct_open_longer_than !== null && ctx.pct_open_longer_than >= 10 && days !== null && days >= 1) {
    ageNote += ctx.pct_open_longer_than >= 100 ? " · longer than any other open posting" : ` · longer than ${ctx.pct_open_longer_than}% of open postings`;
  }
  const cards: { label: string; value: string; note: ReactNode }[] = [
    { label: j.is_open ? "Days open" : "Days it was open", value: days === null ? "—" : fmtInt(days), note: ageNote },
    {
      label: "Reposts", value: fmtInt(prior),
      note: repostNote ?? "",
    },
    {
      label: "Listed pay", value: pay ?? atsPay ?? (j.is_enriched ? "Not listed" : "—"),
      note: payVs,
    },
  ];
  if (j.is_enriched) {
    cards.push({
      label: "Experience asked", value: cap(fmtYears(j.years_experience)),
      note: yearsVs ?? "",
    });
  }
  return (
    <div className="keynums">
      {cards.map((k) => (
        <div key={k.label} className="keynum card">
          <span className="keynum-label">{k.label}</span>
          <span className="keynum-value">{k.value}</span>
          {k.note && <span className="keynum-note">{k.note}</span>}
        </div>
      ))}
    </div>
  );
}
