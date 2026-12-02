import type { Metadata } from "next";
import { shareMeta } from "@/lib/share";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SearchBar } from "../search-bar";
import { RequestButton } from "./request-button";
import { CoMark } from "../co-mark";
import { logoSrc } from "@/lib/logos";
import { findJob, getCompanies, type CheckCompany, type CompanyRow, type FindJobResult } from "@/lib/db";
import { exactCompany, looksLikeLink, matchCompanies } from "@/lib/company-match";
import { PROVIDER_LABELS, parseJobLink, type ParsedLink, type Provider } from "@/lib/check-url";
import { fmtDate, fmtDays, fmtInt, fmtPct } from "@/lib/format";
import { turnstileSiteKey } from "@/lib/turnstile";

const urlParam = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

// Result pages (one per pasted link) are not worth indexing; the bare page is.
export async function generateMetadata({ searchParams }: PageProps<"/check">): Promise<Metadata> {
  const checked = urlParam((await searchParams).url) !== "";
  const meta = {
    title: "Check a job posting",
    description: "Paste a job link to see the posting's history: when it was posted, how long it has been open, reposts and every change.",
    alternates: { canonical: "/check" },
  };
  return {
    ...meta,
    ...shareMeta(meta.title, meta.description, "/check"),
    ...(checked ? { robots: { index: false, follow: true } } : {}),
  };
}

// The search bar's target: a job link OR a company name.
// - A name: one exact match redirects to the company page; otherwise the
//   matching companies are listed here.
// - A link is parsed here, never fetched. A posting we have redirects to its
//   /jobs page; everything else is explained on this page.
// No <Suspense>: a failed lookup returns a 500 (not cached), not a cached page.
export default async function CheckPage({ searchParams }: PageProps<"/check">) {
  const input = urlParam((await searchParams).url).slice(0, 2000);
  const link = parseJobLink(input);

  // A name, or a bare domain like "scale.ai" (parsed as an unsupported link).
  let companies: CompanyRow[] | null = null;
  if (input.trim() && !looksLikeLink(input) && (link.kind === "invalid" || link.kind === "unsupported")) {
    const all = await getCompanies();
    const exact = exactCompany(all, input);
    if (exact) redirect(`/companies/${exact.slug}`);
    companies = matchCompanies(all, input, 20);
    if (companies.length === 0 && link.kind === "unsupported") companies = null; // explain the link instead
  }

  let result: FindJobResult | null = null;
  if (link.kind === "posting") result = await findJob(link.provider, link.token, link.jobId);
  else if (link.kind === "board") result = await findJob(link.provider, link.token, null);
  if (result?.status === "found") redirect(`/jobs/${result.job_id}`);

  const siteKey = result?.status === "not_tracked" ? await turnstileSiteKey() : null;

  return (
    <>
      <div className="page-head">
        <h1>Check a job posting</h1>
        <p className="lede">
          Paste a job link to see what we&apos;ve recorded about the posting: when it went up, how long it has been
          open, whether the same role was posted before, and every change to it. Or type a company name.
        </p>
      </div>
      <SearchBar size="hero" defaultValue={input} autoFocus={link.kind === "empty"} />
      {companies ? (
        <section className="check-result" aria-live="polite">
          <CompanyMatches query={input.trim()} rows={companies} />
        </section>
      ) : link.kind !== "empty" && (
        <section className="check-result" aria-live="polite">
          <Outcome link={link} result={result} siteKey={siteKey} />
        </section>
      )}
    </>
  );
}

function CompanyMatches({ query, rows }: { query: string; rows: CompanyRow[] }) {
  if (rows.length === 0) {
    return (
      <>
        <p><b>No tracked company matches “{query}”.</b></p>
        <p className="muted">
          Paste a link to one job posting instead, or <Link href="/companies">browse all companies we track</Link>.
        </p>
      </>
    );
  }
  return (
    <>
      <p className="muted">Companies matching “{query}”</p>
      <ul className="rows">
        {rows.map((c) => (
          <li key={c.slug}>
            <Link href={`/companies/${c.slug}`} prefetch={false} className="row">
              <CoMark name={c.name} src={logoSrc(c.slug)} />
              <span className="row-title">{c.name}</span>
              <span className="row-chips">
                <span className="pill">{fmtInt(c.open_jobs)} open</span>
                <span className="pill">{fmtPct(c.pct_open_with_pay)} list pay</span>
                <span className="pill">{fmtDays(c.median_open_age_days)} median open</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function Outcome({ link, result, siteKey }: { link: ParsedLink; result: FindJobResult | null; siteKey: string | null }) {
  if (link.kind === "blocked") {
    return (
      <>
        <p><b>{link.site} links can&apos;t be checked.</b></p>
        <p className="muted">
          Tip: on {link.site}, click Apply. If it opens the company&apos;s own job page, paste that link here.
          Or <Link href="/jobs">search by company and title</Link>.
        </p>
      </>
    );
  }
  if (link.kind === "invalid" || result?.status === "bad_input") {
    return <p>That doesn&apos;t look like a job link. Paste the full address of one job posting.</p>;
  }
  if (link.kind === "unsupported") {
    return (
      <>
        <p><b>We can&apos;t read this kind of link yet.</b></p>
        <p className="muted">
          We track job boards hosted by Greenhouse, Lever and Ashby. On a company&apos;s careers page, the Apply
          button often opens one of those; paste that link instead. Or{" "}
          <Link href="/jobs">search by company and title</Link>.
        </p>
      </>
    );
  }
  if (!result || link.kind === "empty") return null;
  const provider = link.provider;

  switch (result.status) {
    case "board":
      return (
        <>
          <p>That&apos;s {result.company.name}&apos;s job board, not a single posting. Open a posting and paste its link.</p>
          <p><Link href={`/companies/${result.company.slug}`}>See all {result.company.name} postings we track →</Link></p>
        </>
      );
    case "pending":
      return (
        <>
          <p>
            <b>We have this posting.</b> We first saw it on {result.company.name}&apos;s job board on{" "}
            {fmtDate(result.first_seen_at)}. Its page appears after our next daily update.
          </p>
          <TrackedSince c={result.company} provider={provider} />
        </>
      );
    case "not_on_board":
      return (
        <>
          <p>
            <b>This posting is not on {result.company.name}&apos;s public job board</b>
            {result.company.last_success_at && <> as of {fmtDate(result.company.last_success_at)}</>}, and we have
            not seen it there since we started tracking that board.
          </p>
          <p className="muted">
            It may have been taken down before we started, or the link may belong to a different board.
          </p>
          <TrackedSince c={result.company} provider={provider} />
        </>
      );
    case "unknown":
      return (
        <>
          <p><b>We don&apos;t have this posting.</b></p>
          <p className="muted">
            Either we don&apos;t track this company yet, or the posting was taken down before we saw it. Try the link
            the Apply button opens, or <Link href="/jobs">search by company and title</Link>.
          </p>
        </>
      );
    case "not_tracked": {
      const token = link.kind === "posting" || link.kind === "board" ? link.token : null;
      return (
        <>
          <p>
            <b>We don&apos;t track this {PROVIDER_LABELS[provider]} board yet</b>
            {token && <> (“{token}”)</>}.
          </p>
          {token && siteKey ? (
            <>
              <p className="muted">Ask us to add it. We review requests by hand, so it can take a while.</p>
              <RequestButton provider={provider} token={token} siteKey={siteKey} />
            </>
          ) : (
            <p className="muted"><Link href="/jobs">Search the companies we track</Link>.</p>
          )}
        </>
      );
    }
    default:
      return null;
  }
}

function TrackedSince({ c, provider }: { c: CheckCompany; provider: Provider }) {
  return (
    <p className="muted small">
      Source: {c.name}&apos;s public {PROVIDER_LABELS[provider]} job board.{" "}
      {c.tracking_since && <>Tracked since {fmtDate(c.tracking_since)}. </>}
      {c.last_success_at && (c.is_active
        ? <>Last checked {fmtDate(c.last_success_at)}. </>
        : <>We stopped checking this board after {fmtDate(c.last_success_at)}. </>)}
      <Link href={`/companies/${c.slug}`}>All {c.name} postings →</Link>
    </p>
  );
}
