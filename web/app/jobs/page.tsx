import type { Metadata } from "next";
import { shareMeta } from "@/lib/share";
import Link from "next/link";
import { SpinButton } from "@/app/ui/spin-button";
import { getCompanies, getListChanges, getSearchWeek, searchJobs } from "@/lib/db";
import { AUTH_ENABLED } from "@/lib/auth-config";
import { SAVED_SEARCHES_ENABLED } from "@/lib/billing-config";
import { JobLine } from "../ui/job-row";
import { rowTags } from "../ui/job-changes";
import { Tag } from "../ui/marker";
import { Dropdown } from "../ui/dropdown";
import { DownloadCsv } from "./download-csv";
import { ExcludePicker } from "./exclude-picker";
import { SortSelect } from "./sort-select";
import { fmtInt } from "@/lib/format";

// 108,878 -> "108k", 2,693 -> "2.6k" (cut off, not rounded up)
function shortK(n: number): string {
  if (n < 1000) return String(n);
  const k = Math.floor(n / 100) / 10;
  return (k >= 100 ? String(Math.floor(k)) : String(k)) + "k";
}
import {
  LEVEL_LABELS, LEVELS, PAGE_SIZE, SORT_LABELS, SORTS, WEEKS, WORK_LABELS, WORK_MODELS,
  hasFilters, isFiltered, maxPage, pageList, parseSearch, searchQuery, type Search,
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

// Yes/no filters shown as chips: each one is a link that turns it on or off.
type Flag = "pay" | "visa" | "fresh" | "old" | "reposted";
const FLAG_CHIPS: [Flag, string][] = [
  ["pay", "Pay listed"], ["visa", "Visa sponsorship"], ["fresh", "Posted this week"],
  ["old", "Open 90+ days"], ["reposted", "Reposted"]
];

const WEEK_ITEMS: [(typeof WEEKS)[number], "post" | "close" | "edit" | "pay" | "up" | "down", string][] = [
  ["new", "post", "new"], ["closed", "close", "closed"], ["edited", "edit", "edited"],
  ["pay_changed", "pay", "pay adjusted"], ["pay_raised", "up", "pay raised"], ["pay_lowered", "down", "pay lowered"],
];

const PAY_ADJUSTED_NOTE = "The company raised one end of the pay range and lowered the other in the same change. For example, $80k to $100k → $70k to $110k.";

const href = (s: Search, change: Partial<Search>) => `/jobs${searchQuery({ ...s, ...change }, 1)}`;

function Chip({ on, to, children }: { on: boolean; to: string; children: React.ReactNode }) {
  return (
    <Link href={to} prefetch={false} className={on ? "fchip on" : "fchip"} aria-pressed={on} rel="nofollow">
      {children}
    </Link>
  );
}

// No <Suspense>: if the query fails (e.g. statement timeout) the page returns
// a 500, which the edge cache does not store, instead of a cached empty list.
export default async function JobsPage({ searchParams }: PageProps<"/jobs">) {
  const sp = await searchParams;
  const s = parseSearch(sp);
  const [{ rows, total }, companies, week] = await Promise.all([searchJobs(s), getCompanies(), getSearchWeek(s)]);
  const changes = await getListChanges(rows.map((j) => j.job_id));
  const open = companies.reduce((n, c) => n + c.open_jobs, 0);
  const hiring = companies.filter((c) => c.open_jobs > 0).length;
  const scopedCompany = s.company ? (companies.find((c) => c.slug === s.company)?.name ?? s.company) : null;
  const lastPage = Math.min(Math.max(1, Math.ceil(total / PAGE_SIZE)), maxPage());

  return (
    <>
      <section className="jobs-band bleed">
        <div className="jobs-band-in">
          <div className="jobs-head">
            <h1 className="page-title">Jobs, with their history</h1>
            <p className="section-lede">
              {shortK(open)}+ open postings from {shortK(hiring)}+ companies.
            </p>
          </div>

          <form id="jobs-form" className="jsearch" action="/jobs" method="get" role="search">
            {s.company && <input type="hidden" name="company" value={s.company} />}
            {FLAG_CHIPS.map(([k]) => s[k] && <input key={k} type="hidden" name={k} value="1" />)}
            {s.week && <input type="hidden" name="week" value={s.week} />}
            <div className="jsearch-main">
              <label className="jfield">
                <span>Role or company</span>
                <input type="search" name="q" defaultValue={s.q} placeholder="e.g. backend engineer, Stripe" maxLength={200} />
              </label>
              <label className="jfield">
                <span>Location</span>
                <input type="text" name="location" defaultValue={s.location} placeholder="e.g. New York, Remote" maxLength={100} />
              </label>
              <SpinButton type="submit" className="btn btn-dark jsearch-go">Search</SpinButton>
            </div>
            <div className="jmore-in">
              <div className="jselect">
                <span>Work model</span>
                <Dropdown name="work" value={s.work ?? ""} options={[["", "Any"], ...WORK_MODELS.map((w): [string, string] => [w, WORK_LABELS[w]])]} />
              </div>
              <div className="jselect">
                <span>Level</span>
                <Dropdown name="level" value={s.level ?? ""} options={[["", "Any"], ...LEVELS.map((l): [string, string] => [l, LEVEL_LABELS[l]])]} />
              </div>
              <label className="jselect jminpay">
                <span>Minimum pay (USD a year)</span>
                <input type="text" name="minpay" inputMode="numeric" autoComplete="off" maxLength={14}
                  defaultValue={s.minPay ?? ""} placeholder="e.g. 150000" />
              </label>
              <ExcludePicker initial={s.exclude} />
            </div>
          </form>

          <div className="fchips" aria-label="Filters">
            {FLAG_CHIPS.map(([k, label]) => <Chip key={k} on={s[k]} to={href(s, { [k]: !s[k] })}>{label}</Chip>)}
            {isFiltered(s) && <Link href="/jobs" prefetch={false} className="fchips-clear">Clear all</Link>}
          </div>
        </div>
      </section>

      <section className="jobs-body">
        <div className="jobs-main">
          <div className="jobs-count">
            <div className="jobs-count-text" aria-live="polite">
              {total === 0
                ? "No postings match."
                : <><strong>{fmtInt(total)} {total === 1 ? "job" : "jobs"}</strong> match</>}
              {scopedCompany && <> · at {scopedCompany} · <Link href={href(s, { company: "" })} prefetch={false}>All companies</Link></>}
              {/* A plain link: this page is edge-cached, so it never reads the session. */}
              {AUTH_ENABLED && total > 0 && <> · <DownloadCsv query={searchQuery(s, 1)} /></>}
              {AUTH_ENABLED && SAVED_SEARCHES_ENABLED && hasFilters(s) && <> · <Link href={`/account/searches/new${searchQuery(s, 1)}`} prefetch={false}>Save this search</Link></>}
            </div>
            <div className="jsort">
              <span>Sort</span>
              <SortSelect value={s.sort} options={SORTS.map((o) => [o, SORT_LABELS[o]])} />
            </div>
          </div>

          {week && (week.new + week.closed + week.edited) > 0 && (
            <section className="wk-box" aria-label="In this search, last 7 days">
              <div className="wk-head">
                <h2 className="eyebrow">In this search · last 7 days</h2>
              </div>
              <ul className="wk-list">
                {WEEK_ITEMS.map(([k, kind, label]) => week[k] > 0 && (
                  <li key={k}>
                    <Link href={href(s, { week: s.week === k ? null : k })} prefetch={false} rel="nofollow"
                      className={s.week === k ? "wk-pick on" : "wk-pick"} aria-pressed={s.week === k}>
                      <Tag kind={kind}><strong>{fmtInt(week[k])}</strong> {label}</Tag>
                      {k === "pay_changed" && (
                        <span className="info-tip" tabIndex={0} role="note" aria-label={PAY_ADJUSTED_NOTE}>
                          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M8 7v4.2M8 4.6v.1" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>
                          <span className="info-tip-box" aria-hidden="true">{PAY_ADJUSTED_NOTE}</span>
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
                {s.week && <li className="wk-clear-li"><Link href={href(s, { week: null })} prefetch={false} className="wk-clear">Clear</Link></li>}
              </ul>
            </section>
          )}

          {rows.length > 0 ? (
            <ul className="jlist">
              {rows.map((j) => (
                <JobLine key={j.job_id} j={j} tags={rowTags(j, changes.get(j.job_id), s.changed)} preferLocation={s.location || undefined} more={j.same_role_count > 1 && (
                  <Link href={href(s, { q: j.title, company: j.company_slug })} prefetch={false} className="jrow-more">
                    +{fmtInt(j.same_role_count - 1)} more with this title
                  </Link>
                )} />
              ))}
            </ul>
          ) : (
            <div className="jempty card">
              <p>Nothing matches this search. Try fewer words or fewer filters.</p>
              {scopedCompany && <p><Link href={href(s, { company: "" })} prefetch={false} className="arrow-link">Search all companies instead of {scopedCompany}<span className="arrow" aria-hidden="true">→</span></Link></p>}
              {isFiltered(s) && <Link href="/jobs" prefetch={false} className="arrow-link">Clear all filters<span className="arrow" aria-hidden="true">→</span></Link>}
            </div>
          )}

          {lastPage > 1 && (
            <nav className="jpager" aria-label="Result pages">
              {s.page > 1
                ? <Link href={`/jobs${searchQuery(s, s.page - 1)}`} prefetch={false} className="jpg jpg-step" aria-label="Previous page"><span aria-hidden="true">&lt;</span></Link>
                : <span className="jpg jpg-step off" aria-hidden="true">&lt;</span>}
              <span className="jpg-nums">
                {pageList(s.page, lastPage).map((n, i) => n === null
                  ? <span key={`gap${i}`} className="jpg-gap" aria-hidden="true">…</span>
                  : n === s.page
                    ? <span key={n} className="jpg on" aria-current="page">{fmtInt(n)}</span>
                    : <Link key={n} href={`/jobs${searchQuery(s, n)}`} prefetch={false} className="jpg" aria-label={`Page ${n}`}>{fmtInt(n)}</Link>)}
              </span>
              <span className="jpg-of">Page {fmtInt(s.page)} of {fmtInt(lastPage)}</span>
              {s.page < lastPage
                ? <Link href={`/jobs${searchQuery(s, s.page + 1)}`} prefetch={false} className="jpg jpg-step" aria-label="Next page"><span aria-hidden="true">&gt;</span></Link>
                : <span className="jpg jpg-step off" aria-hidden="true">&gt;</span>}
            </nav>
          )}

          <p className="fine">
            Work model, level and visa come from an automated reading of each posting&apos;s text and can be
            missing or wrong. Pay is shown only when the posting states it, converted to a yearly amount.
            Source: each company&apos;s public job board.
          </p>
        </div>

      </section>
    </>
  );
}
