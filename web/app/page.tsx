import type { Metadata } from "next";
import { shareMeta } from "@/lib/share";
import { SITE_DESCRIPTION, SITE_TITLE } from "@/lib/site";
import Link from "next/link";
import { Suspense } from "react";
import { getCompanies, getJob, getStateOfHiring } from "@/lib/db";
import { fmtCompaniesAtLeast, fmtDate, fmtDays, fmtInt, fmtPct } from "@/lib/format";
import { Ask, JobThread, Turn } from "./chat";
import { SearchBar } from "./search-bar";
import { CoMark } from "./co-mark";
import { logoSrc } from "@/lib/logos";

export const metadata: Metadata = { alternates: { canonical: "/" }, ...shareMeta(SITE_TITLE, SITE_DESCRIPTION, "/") };

// The real posting shown in "Every posting's history, told like a chat"
// (Rogo, Recruiter, Engineering: pay raised and more years asked on Nov 27,
// 2026). If it ever disappears the section is simply left out.
const DEMO_JOB_ID = "22082";

export default function Home() {
  return (
    <>
      <section className="hero bleed">
        <div className="hero-inner">
          <Suspense fallback={<p className="live">Checked daily</p>}><LivePill /></Suspense>
          <h1>Before you apply, check the posting.</h1>
          <p className="hero-lede">
            Paste a job link to see how long it&apos;s been open and everything that changed. Or type a company to
            see its open roles, pay and hiring pace.
          </p>
          <SearchBar size="hero" />
          <p className="hero-note">
            Works with Greenhouse, Lever and Ashby links. LinkedIn and Indeed links can&apos;t be checked.
          </p>
        </div>
      </section>
      <Suspense fallback={null}><Demo /></Suspense>
      <Suspense fallback={null}><TopCompanies /></Suspense>
      <Suspense fallback={null}><StatsBand /></Suspense>
    </>
  );
}

async function LivePill() {
  const companies = await getCompanies();
  const open = companies.reduce((s, c) => s + c.open_jobs, 0);
  // newest successful board check = when the daily scrape last ran
  const last = companies.reduce<string | null>((m, c) => (c.last_success_at && (!m || c.last_success_at > m) ? c.last_success_at : m), null);
  return (
    <p className="live">
      <span className="dot" aria-hidden="true" />
      {Math.floor(open / 10000) * 10}k+ open postings at {fmtCompaniesAtLeast(companies.length)} tech companies
      {last ? <>, last checked {fmtDate(last)}</> : <>, checked daily</>}
    </p>
  );
}

async function Demo() {
  const j = await getJob(DEMO_JOB_ID);
  if (!j || j.counts.versions < 2) return null;
  const ctx = j.context;
  const days = j.posting_age_days === null ? null : Math.floor(j.posting_age_days);
  const answer = j.is_open && days !== null && (
    <>
      <Ask>How long has it been open?</Ask>
      <Turn>
        <p className="bubble">
          <b>{fmtInt(days)} days</b>, since {fmtDate(j.posted_at ?? j.first_seen_at)}.
          {ctx?.pct_open_longer_than != null && <> Longer than {ctx.pct_open_longer_than}% of the {fmtInt(ctx.open_jobs)} open postings we track.</>}
        </p>
      </Turn>
    </>
  );
  return (
    <section className="split">
      <div className="split-text">
        <h2 className="display">Every posting&apos;s history, told like a chat.</h2>
        <p>Each day we read the company&apos;s job board and write down what changed.</p>
        <ul className="ticks">
          <li>How long it has really been open</li>
          <li>Pay, title and requirement changes, dated</li>
          <li>Reposts of the same role after it closed</li>
          <li>Location, team and remote or onsite changes</li>
          <li>How its age compares with the company&apos;s other open roles</li>
        </ul>
      </div>
      <div className="thread-card">
        <JobThread j={j} after={answer} compact maxChanges={2} />
      </div>
    </section>
  );
}

async function TopCompanies() {
  const companies = await getCompanies();
  const top = companies.slice(0, 8);
  return (
    <section className="outline-card">
      <div className="section-head">
        <h2 className="display-sm">Type a company, get the picture.</h2>
        <Link href="/companies" className="btn-yellow">All {fmtInt(companies.length)} companies →</Link>
      </div>
      <p className="muted">How many roles are open, how many list pay, and how long they stay up.</p>
      <ul className="co-grid">
        {top.map((c) => (
          <li key={c.slug}>
            <Link href={`/companies/${c.slug}`} prefetch={false} className="co-card">
              <CoMark name={c.name} src={logoSrc(c.slug)} />
              <span className="co-name">{c.name}</span>
              <span className="co-stats">
                <span><b>{fmtInt(c.open_jobs)}</b> open</span>
                <span><b>{fmtPct(c.pct_open_with_pay)}</b> list pay</span>
                <span><b>{fmtDays(c.median_open_age_days)}</b> median open</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function StatsBand() {
  const s = await getStateOfHiring();
  if (!s) return null;
  const asOf = s.as_of ? fmtDate(s.as_of) : null;
  return (
    <section className="band bleed">
      <div className="band-inner">
        <dl>
          <div><dt>open postings tracked</dt><dd>{fmtInt(s.open_jobs)}</dd></div>
          <div><dt>tech companies</dt><dd>{fmtInt(s.companies_tracked)}</dd></div>
          <div><dt>of postings list pay</dt><dd>{fmtPct(s.pct_with_pay)}</dd></div>
          <div><dt>median time open</dt><dd>{s.median_open_age_days === null ? "—" : `${Math.round(s.median_open_age_days)} days`}</dd></div>
        </dl>
        <p>
          {asOf && <>As of {asOf} · </>}source: each company&apos;s public job board · facts, not verdicts ·{" "}
          <Link href="/state-of-hiring">State of Hiring →</Link>
        </p>
      </div>
    </section>
  );
}
