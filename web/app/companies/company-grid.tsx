"use client";
// /companies: every tracked company as a card, filtered by name and sorted in
// the browser. The server HTML has the first page of cards (default sort).
import Link from "next/link";
import { useMemo, useState } from "react";
import { fmtInt, fmtPct } from "@/lib/format";
import { CoMark } from "../co-mark";
import { RequestCompany } from "./request-company";

export type CompanyCard = {
  slug: string;
  name: string;
  logo: string | null;
  open_jobs: number;
  pct_open_with_pay: number | null;
  median_open_age_days: number | null;
  new_last_30d: number;
  closed_last_30d: number;
  spark: (number | null)[] | null; // new postings per week, last 12 weeks
};

const SORTS = [["active", "Most active"], ["open", "Most open jobs"], ["az", "A to Z"]] as const;
type Sort = (typeof SORTS)[number][0];
const STEP = 24;

const matches = (name: string, q: string) => {
  const n = name.toLowerCase();
  return n.startsWith(q) || n.includes(" " + q) || n.includes("-" + q);
};
// Postings opened or closed in the last 30 days.
const moves = (c: CompanyCard) => c.new_last_30d + c.closed_last_30d;

// New postings per week over the last 12 weeks: small bars, this week last.
// Weeks before we tracked the company are left empty. Drawn only if it has any activity.
function Spark({ weeks }: { weeks: (number | null)[] }) {
  const max = Math.max(...weeks.map((w) => w ?? 0));
  if (max === 0) return null;
  const total = weeks.reduce<number>((a, w) => a + (w ?? 0), 0);
  const W = 4, G = 2, H = 22;
  return (
    <svg className="spark" width={weeks.length * (W + G) - G} height={H} role="img"
      aria-label={`${fmtInt(total)} new postings in the last 12 weeks`}>
      <title>{`New postings per week, last 12 weeks: ${fmtInt(total)}`}</title>
      {weeks.map((w, i) => w === null ? null : (
        <rect key={i} x={i * (W + G)} y={H - Math.max(2, Math.round((w / max) * H))} width={W}
          height={Math.max(2, Math.round((w / max) * H))} rx="1" className={i === weeks.length - 1 ? "spark-now" : undefined} />
      ))}
    </svg>
  );
}

export function CompanyGrid({ rows, siteKey }: { rows: CompanyCard[]; siteKey: string | null }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("active");
  const [count, setCount] = useState(STEP);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? rows.filter((r) => matches(r.name, q)) : rows.slice();
    const byName = (a: CompanyCard, b: CompanyCard) => a.name.localeCompare(b.name);
    if (sort === "az") list.sort(byName);
    else if (sort === "open") list.sort((a, b) => b.open_jobs - a.open_jobs || byName(a, b));
    else list.sort((a, b) => moves(b) - moves(a) || b.open_jobs - a.open_jobs || byName(a, b));
    return list;
  }, [rows, query, sort]);
  const visible = shown.slice(0, count);

  return (
    <>
      <div className="cg-tools">
        <label className="cg-search">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
          <span className="sr-only">Search companies</span>
          <input type="search" value={query} placeholder="Search companies" autoComplete="off" spellCheck={false}
            onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
            onChange={(e) => { setQuery(e.target.value); setCount(STEP); }} />
        </label>
        <div role="group" aria-label="Sort" className="tabs">
          {SORTS.map(([id, label]) => (
            <button key={id} type="button" className={sort === id ? "tab on" : "tab"} aria-pressed={sort === id}
              onClick={() => { setSort(id); setCount(STEP); }}>{label}</button>
          ))}
        </div>
      </div>
      <p className="cg-count" aria-live="polite">
        {query.trim() ? `${fmtInt(shown.length)} of ${fmtInt(rows.length)} companies` : `${fmtInt(rows.length)} companies`}      </p>
      {shown.length === 0 && query.trim() ? (
        <div className="cg-empty">No tracked company matches “{query.trim()}”. <RequestCompany siteKey={siteKey} label="Request it" className="linkbtn" /></div>
      ) : (
        <ul className="cg">
          {visible.map((c) => (
            <li key={c.slug}>
              <Link href={`/companies/${c.slug}`} prefetch={false} className="card cg-card">
                <span className="cg-who"><CoMark name={c.name} src={c.logo} className="co-logo co-logo-44" /><span className="cg-name">{c.name}</span></span>
                <span className="cg-nums">
                  <span><strong>{fmtInt(c.open_jobs)}</strong> open jobs</span>
                  {c.spark && <Spark weeks={c.spark} />}
                </span>
                <span className="cg-meta">
                  {c.pct_open_with_pay !== null && <>{fmtPct(c.pct_open_with_pay)} list pay</>}
                  {c.pct_open_with_pay !== null && c.median_open_age_days !== null && " · "}
                  {c.median_open_age_days !== null && <>median {fmtInt(c.median_open_age_days)} days open</>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {shown.length > count && (
        <div className="cg-more">
          <button type="button" className="btn btn-dark" onClick={() => setCount((n) => n + STEP * 2)}>
            Show more companies
          </button>
          <span className="cg-more-n">{fmtInt(count)} of {fmtInt(shown.length)}</span>
        </div>
      )}
    </>
  );
}
