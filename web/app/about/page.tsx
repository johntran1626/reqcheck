import type { Metadata } from "next";
import Link from "next/link";
import { shareMeta } from "@/lib/share";
import { CORRECTIONS_EMAIL } from "@/lib/site";
import { getCompanies } from "@/lib/db";
import { fmtCompaniesAtLeast } from "@/lib/format";
import { AtsName } from "../ui/inline-logo";

const TITLE = "About ReqCheck";
const DESCRIPTION =
  "ReqCheck records what companies post on their public job boards and every change to it: how long roles stay open, reposts, pay ranges and edits.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/about" },
  ...shareMeta(TITLE, DESCRIPTION, "/about"),
};

export default async function AboutPage() {
  const companies = await getCompanies();
  const rules: { n: string; t: string; b: React.ReactNode }[] = [
    { n: "01", t: "Facts, not verdicts", b: "We say what changed and when. A role open a long time can be completely ordinary: we never label a posting, and we don’t score companies." },
    { n: "02", t: "Every fact is dated", b: "Each change shows the day we saw it, with a link to the original posting. History starts the day we start tracking a company, and each company page shows that date." },
    {
      n: "03", t: "Public sources only",
      b: <>We read each company&apos;s own public job board on <AtsName provider="greenhouse" />, <AtsName provider="lever" /> or <AtsName provider="ashby" />. Nothing behind a login.</>,
    },
    { n: "04", t: "No ads, no tracking cookies", b: <>Free to browse without an account, and we never sell your data. See the <Link href="/privacy">privacy policy</Link>.</> },
  ];
  return (
    <>
      <section className="about-top">
        <span className="eyebrow">About</span>
        <h1 className="page-title about-h1">Job postings change after they go up. Nobody keeps the old version. We do.</h1>
        <p className="section-lede">
          A posting can be edited, repriced, closed and put back up, and the job board only ever shows the latest copy.
          ReqCheck reads {fmtCompaniesAtLeast(companies.length)} public job boards every day and keeps every version, so
          anyone can see how a role changed and when.
        </p>
      </section>

      <section className="about-rules">
        {rules.map((r) => (
          <div key={r.n} className="card about-rule">
            <span className="about-n">{r.n}</span>
            <span className="about-t">{r.t}</span>
            <span className="about-b">{r.b}</span>
          </div>
        ))}
      </section>

      <section className="about-more">
        <div className="about-col">
          <h2 className="h-card">Who it&apos;s for</h2>
          <p><strong>Job seekers</strong> checking how long a role has been open and whether it changed. This is free.</p>
          <p>
            <strong>Tech recruiters and investors</strong> who want to see which companies are hiring, for what and at
            what pay. Email alerts, saved searches and CSV export are live on paid plans.
          </p>
        </div>
        <div className="about-col">
          <h2 className="h-card">Independence</h2>
          <p>
            ReqCheck is an independent project. We are not affiliated with the companies shown or with Greenhouse, Lever
            or Ashby, and we don&apos;t take money from companies to change how they appear. Pay, level and similar
            details are read from the posting text by software; a pay figure is shown only when the exact quote is in
            the posting.
          </p>
        </div>
      </section>

      <section className="about-band">
        <div className="about-band-copy">
          <span className="about-band-t">See something wrong?</span>
          <span className="about-band-b">
            Every job page has a &quot;Report a correction&quot; link, or write to{" "}
            <a href={`mailto:${CORRECTIONS_EMAIL}`}>{CORRECTIONS_EMAIL}</a>. We read every report. Questions:{" "}
            <a href="mailto:hello@getreqcheck.com">hello@getreqcheck.com</a>.
          </span>
        </div>
        <div className="btn-row btn-row-center">
          <Link href="/data" className="btn btn-dark">How the data works</Link>
          <Link href="/roadmap" className="arrow-link">What we&apos;re building<span className="arrow" aria-hidden="true">→</span></Link>
        </div>
      </section>
    </>
  );
}
