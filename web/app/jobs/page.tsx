import type { Metadata } from "next";
import { shareMeta } from "@/lib/share";
import Link from "next/link";
import { searchJobs } from "@/lib/db";
import { logoSrc } from "@/lib/logos";
import { CoMark } from "../co-mark";
import { ExcludePicker } from "./exclude-picker";
import { factLabel, fmtDate, fmtDays, fmtInt, fmtPayRange } from "@/lib/format";
import {
  LEVEL_LABELS, LEVELS, PAGE_SIZE, SORT_LABELS, SORTS, WORK_LABELS, WORK_MODELS,
  isFiltered, jobMeta, maxPage, parseSearch, searchQuery,
} from "@/lib/search";

// Filtered/paged result lists are not worth indexing; the plain list is.
export async function generateMetadata({ searchParams }: PageProps<"/jobs">): Promise<Metadata> {
  const s = parseSearch(await searchParams);
  const meta = {
    title: s.q ? `“${s.q}” jobs` : "Search open jobs",
    description: "Search open job postings from tracked company career boards: how long each has been open, listed pay and every change.",
    alternates: { canonical: "/jobs" },
  };
  return {
    ...meta,
    ...shareMeta(meta.title, meta.description, "/jobs"),
    ...(isFiltered(s) ? { robots: { index: false, follow: true } } : {}),
  };
}

// No <Suspense>: if the query fails (e.g. statement timeout) the page returns
// a 500, which the edge cache does not store, instead of a cached empty list.
export default async function JobsPage({ searchParams }: PageProps<"/jobs">) {
  const s = parseSearch(await searchParams);
  const { rows, total } = await searchJobs(s);
  const lastPage = Math.min(Math.max(1, Math.ceil(total / PAGE_SIZE)), maxPage());
  const first = (s.page - 1) * PAGE_SIZE + 1;

  return (
    <>
      <div className="page-head">
        <h1>Search jobs</h1>
        <p className="lede">
          Open postings from the career boards we check daily. Every job links to its full history, including
          when it was posted, how long it has been open and each change since.
        </p>
      </div>

      <form className="search" action="/jobs" method="get" role="search">
        <div className="search-main">
          <label>
            <span>Keywords</span>
            <input type="search" name="q" defaultValue={s.q} placeholder="e.g. backend engineer, Stripe" maxLength={200} />
          </label>
          <label>
            <span>Location</span>
            <input type="text" name="location" defaultValue={s.location} placeholder="e.g. New York, Remote" maxLength={100} />
          </label>
          <button type="submit" className="btn-ink">Search</button>
        </div>
        <div className="search-filters">
          <label>
            <span>Work model</span>
            <select name="work" defaultValue={s.work ?? ""}>
              <option value="">Any</option>
              {WORK_MODELS.map((w) => <option key={w} value={w}>{WORK_LABELS[w]}</option>)}
            </select>
          </label>
          <label>
            <span>Level</span>
            <select name="level" defaultValue={s.level ?? ""}>
              <option value="">Any</option>
              {LEVELS.map((l) => <option key={l} value={l}>{LEVEL_LABELS[l]}</option>)}
            </select>
          </label>
          <label>
            <span>Sort</span>
            <select name="sort" defaultValue={s.sort}>
              {SORTS.map((o) => <option key={o} value={o}>{SORT_LABELS[o]}</option>)}
            </select>
          </label>
          <ExcludePicker initial={s.exclude} />
          <div className="search-checks">
            <label className="toggle-pill"><input type="checkbox" name="pay" value="1" defaultChecked={s.pay} /> Lists pay</label>
            <label className="toggle-pill"><input type="checkbox" name="visa" value="1" defaultChecked={s.visa} /> Says it sponsors visas</label>
            <label className="toggle-pill"><input type="checkbox" name="fresh" value="1" defaultChecked={s.fresh} /> Posted this week</label>
            <label className="toggle-pill"><input type="checkbox" name="old" value="1" defaultChecked={s.old} /> Open 90+ days</label>
            <label className="toggle-pill"><input type="checkbox" name="reposted" value="1" defaultChecked={s.reposted} /> Reposted</label>
          </div>
          {isFiltered(s) && <Link href="/jobs" className="reset">Clear all</Link>}
        </div>
      </form>

      <p className="result-count" aria-live="polite">
        {total === 0
          ? "No postings match."
          : <><b>{fmtInt(first)}–{fmtInt(first + rows.length - 1)}</b> of <b>{fmtInt(total)}</b> open postings</>}
      </p>

      <ul className="rows">
        {rows.map((j) => {
          const pay = fmtPayRange(j.pay_min_annual, j.pay_max_annual, j.pay_currency);
          const where = jobMeta(j);
          return (
            <li key={j.job_id} className="job-row">
              <CoMark name={j.company} src={logoSrc(j.company_slug)} />
              <div className="job-main">
                <Link href={`/jobs/${j.job_id}`} prefetch={false} className="job-title">{j.title}</Link>
                <p className="row-meta">
                  <Link href={`/companies/${j.company_slug}`} prefetch={false} className="job-company">{j.company}</Link>
                  {where && <> · {where}</>}
                </p>
                {j.facts && j.facts.length > 0 && (
                  <ul className="chips">{j.facts.map((f) => <li key={f}>{factLabel(f)}</li>)}</ul>
                )}
              </div>
              <div className="job-side">
                {pay && <span className="row-pay">{pay}</span>}
                <span className={j.is_open ? "pill" : "pill pill-closed"}>
                  {j.is_open
                    ? <>posted {fmtDate(j.posted_at)} · {fmtDays(j.posting_age_days)} open</>
                    : <>closed {fmtDate(j.closed_at)}</>}
                </span>
              </div>
            </li>
          );
        })}
      </ul>

      {lastPage > 1 && (
        <nav className="pager" aria-label="Result pages">
          {s.page > 1 ? <Link href={`/jobs${searchQuery(s, s.page - 1)}`} prefetch={false} className="btn-ink">← Previous</Link> : <span />}
          <span className="muted">Page {fmtInt(s.page)} of {fmtInt(lastPage)}</span>
          {s.page < lastPage ? <Link href={`/jobs${searchQuery(s, s.page + 1)}`} prefetch={false} className="btn-ink">Next →</Link> : <span />}
        </nav>
      )}

      <p className="fine">
        Work model, level and visa come from an automated reading of each posting&apos;s text and can be
        missing or wrong. Pay is shown only when the posting states it, converted to a yearly amount.
        Source: each company&apos;s public job board.
      </p>
    </>
  );
}
