import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { getJob, type Job } from "@/lib/db";
import { PROVIDER_LABELS, type Provider } from "@/lib/check-url";
import { CORRECTIONS_EMAIL } from "@/lib/site";
import { jobShareText, shareMeta } from "@/lib/share";
import { changeLabel, factLabel, fmtAtsValue, fmtDate, fmtInt, fmtPayRange, fmtYears } from "@/lib/format";
import { LEVEL_LABELS, WORK_LABELS } from "@/lib/search";
import { JobThread } from "../../chat";
import { Stat } from "../../cards";
import { AskBox } from "./ask-box";
import { askConfigured } from "@/lib/ask";
import { turnstileSiteKey } from "@/lib/turnstile";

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

// Waits for its data (no <Suspense>) so an unknown id returns a real 404.
export default async function JobPage({ params }: PageProps<"/jobs/[id]">) {
  const j = await getJob((await params).id);
  if (!j) notFound();
  const pay = fmtPayRange(j.pay.min_annual, j.pay.max_annual, j.pay.currency);
  const changeFacts = j.change_facts ?? [];
  const ctx = j.is_open ? j.context : null;
  const siteKey = (await askConfigured()) ? await turnstileSiteKey() : null;

  return (
    <>
      <p className="crumbs">
        <Link href="/companies">Companies</Link> / <Link href={`/companies/${j.company.slug}`}>{j.company.name}</Link> /
      </p>
      <div className="page-head">
        <h1>{j.title}</h1>
        <p className="meta">
          {[
            j.company.name, j.location, j.department, fmtAtsValue(j.employment_type),
            j.work_model && j.work_model !== "unknown" && (WORK_LABELS[j.work_model] ?? j.work_model),
            j.seniority && j.seniority !== "unknown" && (LEVEL_LABELS[j.seniority] ?? j.seniority),
          ].filter(Boolean).join(" · ")}
        </p>
        <ul className="pills">
          <li className={j.is_open ? "pill-open" : "pill-closed"}>{j.is_open ? "Open" : `Closed ${fmtDate(j.closed_at)}`}</li>
          <li>Posted {fmtDate(j.posted_at)}</li>
          {j.url && j.is_open && (
            <li className="pill-ink"><a href={j.url} rel="nofollow noopener" target="_blank">Original posting ↗</a></li>
          )}
        </ul>
      </div>

      {(changeFacts.length > 0 || (j.facts && j.facts.length > 0)) && (
        <section className="glance">
          <h2>At a glance</h2>
          <ul className="chips">
            {changeFacts.map((f) => <li key={f}>{changeLabel(f)}</li>)}
            {(j.facts ?? []).map((f) => <li key={f}>{factLabel(f)}</li>)}
          </ul>
        </section>
      )}

      <div className="two-col">
        <section className="thread-card" aria-label="Posting history">
          <JobThread j={j} intro={summaryLines(j, pay)} />
          {siteKey && <AskBox jobId={j.job_id} siteKey={siteKey} />}
        </section>

        <aside className="side">
          <dl className="fact-card">
            <Stat label="Pay (annual)" value={pay ?? (j.is_enriched ? "Not Listed" : "—")} wide />
            <Stat label="Experience asked" value={j.is_enriched ? fmtYears(j.years_experience).replace("not listed", "Not Listed") : "—"} wide />
            <Stat label={j.is_open ? "Days open" : "Days it was open"} value={j.posting_age_days === null ? "—" : fmtInt(Math.floor(j.posting_age_days))} />
            <Stat label="Reposts" value={fmtInt(j.counts.prior_closed_postings)} />
            {j.counts.duplicate_open_postings > 0 && (
              <Stat label="Other open postings, same role" value={fmtInt(j.counts.duplicate_open_postings)} />
            )}
          </dl>
          {ctx && ctx.pct_open_longer_than !== null && (
            <div className="soft-card">
              <p className="soft-title">Open longer than</p>
              <Meter pct={ctx.pct_open_longer_than} label={`${ctx.pct_open_longer_than}% of all open postings`} />
              {ctx.company_open_jobs > 1 && ctx.company_pct_open_longer_than !== null && (
                <Meter pct={ctx.company_pct_open_longer_than}
                  label={`${ctx.company_pct_open_longer_than}% of ${j.company.name}'s open postings`} />
              )}
            </div>
          )}
          <SourceNote j={j} />
        </aside>
      </div>

      {j.lineage.length > 0 && (
        <section>
          <h2>Other postings of this role</h2>
          <ul className="rows">
            {j.lineage.slice().reverse().map((p) => (
              <li key={p.job_id}>
                <Link href={`/jobs/${p.job_id}`} prefetch={false} className="row">
                  <span className="row-title">{p.title}</span>
                  <span className="row-meta">{p.location}</span>
                  <span className="pill">{p.is_open ? `open · first seen ${fmtDate(p.first_seen_at)}` : `closed ${fmtDate(p.closed_at)}`}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

const plural = (n: number, one: string, many = `${one}s`) => `${fmtInt(n)} ${n === 1 ? one : many}`;

// Plain-language summary, shown as the first bubbles of the thread: dated
// facts and comparisons, never a verdict.
function summaryLines(j: Job, pay: string | null): ReactNode[] {
  const days = j.posting_age_days === null ? null : Math.floor(j.posting_age_days);
  const ctx = j.context;
  const c = j.company;
  const lines: ReactNode[] = [];

  if (j.is_open) {
    let age: ReactNode = days === null ? <>Open.</> : days < 1
      ? <>Posted today ({fmtDate(j.posted_at)}).</>
      : <>Open for <b>{plural(days, "day")}</b>, since {fmtDate(j.posted_at)}.</>;
    // Only when it says something: "longer than 0%" of a day-old posting doesn't.
    if (ctx && ctx.pct_open_longer_than !== null && ctx.pct_open_longer_than >= 10 && days !== null && days >= 1) {
      // 100 = open longer than every other open posting
      const longer = (pct: number) => (pct >= 100 ? <>longer than <b>any other</b></> : <>longer than <b>{pct}%</b></>);
      const cpct = ctx.company_pct_open_longer_than;
      const co = ctx.company_open_jobs > 1 && cpct !== null && cpct >= 10
        ? <>, and {longer(cpct)} of {c.name}&apos;s {fmtInt(ctx.company_open_jobs)} open postings (their median:{" "}
            {plural(Math.round(ctx.company_median_open_age_days ?? 0), "day")})</>
        : null;
      age = <>{age} That&apos;s {longer(ctx.pct_open_longer_than)} of the {fmtInt(ctx.open_jobs)} open postings we track{co}.</>;
    }
    lines.push(age);
  } else {
    lines.push(<>Closed on {fmtDate(j.closed_at)}{days !== null && <>, after {plural(days, "day")}</>}.</>);
  }

  const rest: ReactNode[] = [];
  const prior = j.counts.prior_closed_postings;
  if (prior > 0) {
    rest.push(<>The same role was posted <b>{plural(prior, "time")}</b> before
      {j.counts.last_prior_closed_at && <>; the last earlier posting closed {fmtDate(j.counts.last_prior_closed_at)}</>}.</>);
  }
  const dup = j.counts.duplicate_open_postings;
  if (dup > 0) rest.push(<>{plural(dup, "other open posting")} for the same role right now.</>);
  const changes = j.counts.versions - 1;
  rest.push(changes > 0
    ? <>Changed <b>{plural(changes, "time")}</b> since we first saw it on {fmtDate(j.first_seen_at)}.</>
    : <>No changes since we first saw it on {fmtDate(j.first_seen_at)}.</>);
  if (pay) rest.push(<>Lists pay: <b>{pay}</b>.</>);
  else if (j.is_enriched) rest.push(<>No pay range listed.</>);
  lines.push(<>{rest.map((r, i) => <span key={i}>{i > 0 && " "}{r}</span>)}</>);
  return lines;
}

function SourceNote({ j }: { j: Job }) {
  const c = j.company;
  const board = c.ats_provider && c.ats_provider in PROVIDER_LABELS
    ? `${c.name}'s public ${PROVIDER_LABELS[c.ats_provider as Provider]} job board`
    : `${c.name}'s public job board`;
  const subject = encodeURIComponent(`Correction: ${j.title} at ${c.name} (job ${j.job_id})`);
  return (
    <p className="fine">
      Source: {board}{c.tracking_since && <>, tracked since {fmtDate(c.tracking_since)}</>}. <a href={`mailto:${CORRECTIONS_EMAIL}?subject=${subject}`}>Report a correction</a>
    </p>
  );
}

function Meter({ pct, label }: { pct: number; label: string }) {
  return (
    <div className="meter">
      <span>{label}</span>
      <span className="meter-track" aria-hidden="true"><span style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} /></span>
    </div>
  );
}
