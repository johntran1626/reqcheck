import type { Metadata } from "next";
import { shareMeta } from "@/lib/share";
import Link from "next/link";
import type { ReactNode } from "react";
import { getStateOfHiring, type StateOfHiring } from "@/lib/db";
import { fmtDate, fmtInt, fmtMoney, fmtPct } from "@/lib/format";
import { LEVEL_LABELS, LEVELS, WORK_LABELS } from "@/lib/search";

const TITLE = "State of Hiring: open roles, pay transparency and how long jobs stay open";
const DESCRIPTION =
  "Numbers across every job posting we track on company career boards: how many list pay, how long roles stay open, remote vs onsite, and pay by level.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/state-of-hiring" },
  ...shareMeta(TITLE, DESCRIPTION, "/state-of-hiring"),
};


// No <Suspense>: a failed query returns a 500 (not cached) instead of a cached
// empty page.
export default async function StateOfHiringPage() {
  const s = await getStateOfHiring();
  if (!s) throw new Error("web.state_of_hiring() returned nothing");


  const kpis: { label: string; value: string; note: string }[] = [
    { label: "Open jobs", value: fmtInt(s.open_jobs), note: `at ${fmtInt(s.companies_hiring)} companies hiring` },
    { label: "List pay", value: fmtPct(s.pct_with_pay), note: "of open postings state a range" },
    { label: "Median days open", value: fmtInt(s.median_open_age_days), note: `${fmtPct(s.pct_open_90_plus_days)} are open 90+ days` },
    { label: "New postings", value: fmtInt(s.new_last_30d), note: `${fmtInt(s.closed_last_30d)} closed, in the last 30 days` },
  ];
  if (s.edited_postings !== undefined) {
    kpis.push({ label: "Edited after going live", value: fmtInt(s.edited_postings), note: `postings, in the last 30 days` });
  }

  return (
    <>
      <section className="soh-top">
        <span className="eyebrow">State of Hiring <span className="eyebrow-dim">· data as of {fmtDate(s.as_of)}</span></span>
        <h1 className="page-title">Tech hiring, from the job boards</h1>
        <p className="section-lede">
          What {fmtInt(s.companies_tracked)} companies have open, how long roles stay up and what they pay, read from
          their public job boards. Updated every day.
        </p>
        <div className="keynums">
          {kpis.map((k) => (
            <div key={k.label} className="keynum card">
              <span className="keynum-label">{k.label}</span>
              <span className="keynum-value">{k.value}</span>
              <span className="keynum-note">{k.note}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="soh-grid">
        <LevelCard counts={s.seniority} />
        <PayCard pay={s.usd_pay_by_seniority} />
        <SkillsCard skills={s.top_skills} total={s.skills_companies_total} />
        <div className="soh-stack">
          <WorkCard counts={s.work_model} />
          <VisaCard counts={s.visa_sponsorship} />
        </div>
      </section>

      <p className="fine soh-fine">
        Source: each company&apos;s public job board. Level, work model, skills and visa come from an automated reading of
        each posting&apos;s text ({fmtInt(s.open_jobs_enriched)} of {fmtInt(s.open_jobs)} open postings read) and can be
        missing or wrong. <Link href="/data">How we count</Link>
      </p>
    </>
  );
}

const levelRank = (l: string) => {
  const i = (LEVELS as readonly string[]).indexOf(l);
  return i === -1 ? LEVELS.length : i;
};

function Bar({ label, pct, value, yellow, grey }: { label: ReactNode; pct: number; value: string; yellow?: boolean; grey?: boolean }) {
  return (
    <div className="bar-row">
      <span className="bar-label">{label}</span>
      <span className="bar-track"><span className={yellow ? "bar-fill bar-green" : grey ? "bar-fill bar-grey" : "bar-fill"} style={{ width: `${Math.max(pct, 1)}%` }} /></span>
      <span className="bar-n bar-n-wide">{value}</span>
    </div>
  );
}

function PayCard({ pay }: { pay: StateOfHiring["usd_pay_by_seniority"] }) {
  if (pay.length === 0) return null;
  const rows = [...pay].sort((x, y) => levelRank(x.seniority) - levelRank(y.seniority));
  const max = Math.max(1, ...rows.map((r) => r.median_annual_midpoint));
  return (
    <div className="card co-card">
      <h2 className="h-card">Listed pay by level</h2>
      <span className="co-card-sub">Median midpoint of US-dollar pay ranges, per year</span>
      <div className="bars">
        {rows.map((r) => (
          <Bar key={r.seniority} yellow pct={(100 * r.median_annual_midpoint) / max} value={fmtMoney(r.median_annual_midpoint)}
            label={<Link href={`/jobs?level=${r.seniority}&pay=1`} prefetch={false}>{LEVEL_LABELS[r.seniority] ?? r.seniority}</Link>} />
        ))}
      </div>
    </div>
  );
}

function WorkCard({ counts }: { counts: StateOfHiring["work_model"] }) {
  if (!counts) return null;
  const keys = ["remote", "hybrid", "onsite"].filter((k) => counts[k]);
  const stated = keys.reduce((n, k) => n + counts[k], 0);
  if (stated === 0) return null;
  return (
    <div className="card co-card">
      <h2 className="h-card">Remote, hybrid, onsite</h2>
      <div className="bars">
        {keys.map((k) => (
          <Bar key={k} pct={(100 * counts[k]) / stated} value={fmtPct((100 * counts[k]) / stated)}
            label={<Link href={`/jobs?work=${k}`} prefetch={false}>{WORK_LABELS[k]}</Link>} />
        ))}
      </div>
      <span className="side-fine">
        Of {fmtInt(stated)} open postings that say{counts.unknown ? <>; {fmtInt(counts.unknown)} don&apos;t</> : null}.
      </span>
    </div>
  );
}

// Bars show how many hiring companies name the skill (a company posting one role in
// many cities counts once). No links: job search only reads titles.
function SkillsCard({ skills, total }: { skills: StateOfHiring["top_skills"]; total: StateOfHiring["skills_companies_total"] }) {
  if (!skills || skills.length === 0 || !total) return null;
  const max = Math.max(...skills.map((r) => r.companies));
  return (
    <div className="card co-card">
      <h2 className="h-card">Skills in demand</h2>
      <div className="bars">
        {skills.slice(0, 10).map((r) => <Bar key={r.skill} label={r.skill} pct={(100 * r.companies) / max} value={fmtInt(r.companies)} />)}
      </div>
    </div>
  );
}

function LevelCard({ counts }: { counts: StateOfHiring["seniority"] }) {
  if (!counts) return null;
  const keys = [...LEVELS.filter((k) => counts[k]), ...Object.keys(counts).filter((k) => !(LEVELS as readonly string[]).includes(k) && k !== "unknown")];
  const total = keys.reduce((n, k) => n + counts[k], 0);
  if (total === 0) return null;
  const max = Math.max(...keys.map((k) => counts[k]));
  return (
    <div className="card co-card">
      <h2 className="h-card">Open jobs by level</h2>
      <div className="bars">
        {keys.map((k) => {
          const pct = (100 * counts[k]) / total;
          return (
            <Bar key={k} pct={(100 * counts[k]) / max} value={pct < 1 ? "<1%" : fmtPct(pct)}
              label={<Link href={`/jobs?level=${k}`} prefetch={false}>{LEVEL_LABELS[k] ?? k}</Link>} />
          );
        })}
      </div>
    </div>
  );
}

// About 9 in 10 postings say nothing about visas, so the bar covers only the postings
// that do, and a line says how many are silent.
function VisaCard({ counts }: { counts: StateOfHiring["visa_sponsorship"] }) {
  if (!counts) return null;
  const offered = counts.offered ?? 0;
  const notOffered = counts.not_offered ?? 0;
  const mentioned = offered + notOffered;
  const all = Object.values(counts).reduce((n, v) => n + v, 0);
  if (mentioned === 0 || all === 0) return null;
  const share = (n: number) => (100 * n) / mentioned;
  return (
    <div className="card co-card">
      <h2 className="h-card">Visa sponsorship</h2>
      <div className="wm-bar" aria-hidden="true">
        <span className="wm-yes" style={{ width: `${share(offered)}%` }} />
        <span className="wm-no" style={{ width: `${share(notOffered)}%` }} />
      </div>
      <div className="legend">
        <span><i className="sw sw-dark" /><Link href="/jobs?visa=1" prefetch={false}>Offered</Link> {fmtPct(share(offered))}</span>
        <span><i className="sw sw-no" />Not offered {fmtPct(share(notOffered))}</span>
      </div>
      <span className="side-fine">
        Only the {fmtInt(mentioned)} postings that mention visas ({fmtPct((100 * mentioned) / all)} of all). The other{" "}
        {fmtPct(100 - (100 * mentioned) / all)} don&apos;t say.
      </span>
    </div>
  );
}
