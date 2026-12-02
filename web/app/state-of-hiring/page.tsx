import type { Metadata } from "next";
import { shareMeta } from "@/lib/share";
import Link from "next/link";
import { getStateOfHiring, type StateOfHiring } from "@/lib/db";
import { fmtDate, fmtInt, fmtMoney, fmtPct } from "@/lib/format";
import { LEVEL_LABELS, LEVELS } from "@/lib/search";
import { HBar, Stat, WorkModelCard } from "../cards";

const TITLE = "State of Hiring: open roles, pay transparency and how long jobs stay open";
const DESCRIPTION =
  "Numbers across every job posting we track on company career boards: how many list pay, how long roles stay open, remote vs onsite, and pay by level.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/state-of-hiring" },
  ...shareMeta(TITLE, DESCRIPTION, "/state-of-hiring"),
};

const DAY = 86_400_000;

// No <Suspense>: a failed query returns a 500 (not cached) instead of a cached
// empty page.
export default async function StateOfHiringPage() {
  const s = await getStateOfHiring();
  if (!s) throw new Error("web.state_of_hiring() returned nothing");

  // While tracking is younger than 30 days, "last 30 days" really means "since we started".
  const young = s.tracking_since !== null && s.as_of !== null &&
    new Date(s.as_of).getTime() - new Date(s.tracking_since).getTime() < 30 * DAY;
  const window30 = young ? `since ${fmtDate(s.tracking_since)}` : "last 30 days";

  const pay = [...s.usd_pay_by_seniority].sort((x, y) => levelRank(x.seniority) - levelRank(y.seniority));
  const maxPay = Math.max(1, ...pay.map((r) => r.median_annual_midpoint));

  return (
    <>
      <div className="page-head">
        <h1>State of Hiring</h1>
        <p className="meta">
          Data as of {fmtDate(s.as_of)}
        </p>
      </div>

      <dl className="stat-cards">
        <Stat label="Open jobs" value={fmtInt(s.open_jobs)} lead />
        <Stat label="Companies hiring" value={fmtInt(s.companies_hiring)} />
        <Stat label="List pay" value={fmtPct(s.pct_with_pay)} />
        <Stat label="Median days open" value={fmtInt(s.median_open_age_days)} />
      </dl>
      <dl className="stat-cards stat-cards-sm">
        <Stat label="Open 90+ days" value={fmtPct(s.pct_open_90_plus_days)} />
        {s.edited_postings !== undefined && (
          <Stat label={`Postings edited after going live, ${window30}`} value={fmtInt(s.edited_postings)} />
        )}
        <Stat label={`New postings, ${window30}`} value={fmtInt(s.new_last_30d)} />
        <Stat label={`Closed postings, ${window30}`} value={fmtInt(s.closed_last_30d)} />
      </dl>

      <div className="card-row card-row-even">
        {pay.length > 0 && (
          <section className="outline-card">
            <h2>Listed pay by level</h2>
            <div className="hbars hbars-wide">
              {pay.map((r) => (
                <HBar
                  key={r.seniority}
                  label={<><Link href={`/jobs?level=${r.seniority}&pay=1`} prefetch={false}>{LEVEL_LABELS[r.seniority] ?? r.seniority}</Link><span className="muted"> · {fmtInt(r.jobs)}</span></>}
                  pct={(100 * r.median_annual_midpoint) / maxPay}
                  value={fmtMoney(r.median_annual_midpoint)}
                />
              ))}
            </div>
          </section>
        )}
        <Breakdown
          title="Level"
          counts={s.seniority}
          order={[...LEVELS]}
          labels={LEVEL_LABELS}
          query={(k) => `/jobs?level=${k}`}
        />
      </div>

      <div className="card-row card-row-even">
        <SkillsCard skills={s.top_skills} total={s.skills_companies_total} />
        <div className="card-stack">
          <WorkModelCard
            counts={s.work_model}
            link={(k) => `/jobs?work=${k}`}
          />
          <VisaCard counts={s.visa_sponsorship} />
        </div>
      </div>

    </>
  );
}

// Most common skills across open postings. Bars show how many hiring companies name the
// skill (a company posting one role in many cities counts once). No links: job search only reads
// titles, so a skill link would not find these postings.
function SkillsCard({ skills, total }: { skills: StateOfHiring["top_skills"]; total: StateOfHiring["skills_companies_total"] }) {
  if (!skills || skills.length === 0 || !total) return null;
  const share = (n: number) => (100 * n) / total;
  const max = Math.max(...skills.map((r) => share(r.companies)));
  return (
    <section className="outline-card">
      <h2>Skills in demand</h2>
      <div className="hbars hbars-wide">
        {skills.map((r) => (
          <HBar
            key={r.skill}
            label={r.skill}
            pct={(100 * share(r.companies)) / max}
            value={fmtInt(r.companies)}
          />
        ))}
      </div>
      <p className="fine">Number of hiring companies with an open posting that names the skill.</p>
    </section>
  );
}

// Visa sponsorship. About 9 in 10 postings say nothing about visas, so the bar covers only the
// postings that do (offered vs not offered) and a line says how many are silent. Otherwise the bar
// would be almost empty and read as "few jobs sponsor".
function VisaCard({ counts }: { counts: StateOfHiring["visa_sponsorship"] }) {
  if (!counts) return null;
  const offered = counts.offered ?? 0;
  const notOffered = counts.not_offered ?? 0;
  const mentioned = offered + notOffered;
  const all = Object.values(counts).reduce((n, v) => n + v, 0);
  if (mentioned === 0 || all === 0) return null;
  const share = (n: number) => (100 * n) / mentioned;
  return (
    <section className="outline-card">
      <h2>Visa sponsorship</h2>
      <div className="stack-bar" aria-hidden="true">
        <span className="stack-hybrid" style={{ width: `${share(offered)}%` }} />
        <span className="stack-onsite" style={{ width: `${share(notOffered)}%` }} />
      </div>
      <ul className="stack-legend">
        <li>
          <span className="stack-dot stack-hybrid" aria-hidden="true" />
          <Link href="/jobs?visa=1" prefetch={false}>Offered</Link>{" "}
          <b>{fmtPct(share(offered))}</b> <span className="muted">({fmtInt(offered)})</span>
        </li>
        <li>
          <span className="stack-dot stack-onsite" aria-hidden="true" />
          Not offered <b>{fmtPct(share(notOffered))}</b> <span className="muted">({fmtInt(notOffered)})</span>
        </li>
      </ul>
      <p className="fine">
        Only the {fmtInt(mentioned)} postings that mention visas ({fmtPct((100 * mentioned) / all)} of all).
        The other {fmtPct(100 - (100 * mentioned) / all)} don&apos;t say.
      </p>
    </section>
  );
}

const levelRank = (l: string) => {
  const i = (LEVELS as readonly string[]).indexOf(l);
  return i === -1 ? LEVELS.length : i;
};

// One bar per value, share of all counted postings; "unknown" goes last.
function Breakdown({ title, counts, order, labels, query }: {
  title: string;
  counts: StateOfHiring["seniority"];
  order: string[];
  labels: Record<string, string>;
  query: (key: string) => string | null;
}) {
  if (!counts) return null;
  const keys = [...order.filter((k) => counts[k]), ...Object.keys(counts).filter((k) => !order.includes(k) && k !== "unknown")];
  if (counts.unknown) keys.push("unknown");
  const total = keys.reduce((n, k) => n + counts[k], 0);
  if (total === 0) return null;
  const max = Math.max(...keys.map((k) => counts[k]));
  return (
    <section className="outline-card">
      <h2>{title}</h2>
      <div className="hbars hbars-wide">
        {keys.map((k) => {
          const pct = (100 * counts[k]) / total;
          const href = k === "unknown" ? null : query(k);
          const label = labels[k] ?? k;
          return (
            <HBar
              key={k}
              label={<>{href ? <Link href={href} prefetch={false}>{label}</Link> : label}<span className="muted"> · {fmtInt(counts[k])}</span></>}
              pct={Math.max((100 * counts[k]) / max, 1)}
              value={pct < 1 && pct > 0 ? "<1%" : fmtPct(pct)}
            />
          );
        })}
      </div>
    </section>
  );
}
