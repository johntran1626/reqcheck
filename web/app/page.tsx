import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { Suspense } from "react";
import { shareMeta } from "@/lib/share";
import { SITE_DESCRIPTION, SITE_TITLE, SITE_URL } from "@/lib/site";
import { getCompanies, getWeekTotals } from "@/lib/db";
import { getHomePicks } from "@/lib/home-picks";
import { BILLING_ENABLED } from "@/lib/billing-config";
import { CountUp } from "./ui/count-up";
import { LogoLanes, pickLaneCompanies } from "./ui/logo-lanes";
import { HistoryCard } from "./_home/history-card";
import { Features } from "./_home/features";

export const metadata: Metadata = { alternates: { canonical: "/" }, ...shareMeta(SITE_TITLE, SITE_DESCRIPTION, "/") };

const JSON_LD = JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", name: "ReqCheck", url: SITE_URL },
    { "@type": "Organization", name: "ReqCheck", url: SITE_URL, logo: `${SITE_URL}/icon.png` },
  ],
});

export default async function Home() {
  const [companies, week] = await Promise.all([getCompanies(), getWeekTotals()]);
  const changes = week ? week.new_count + week.closed_count + week.edited_count : 0;
  const open = companies.reduce((s, c) => s + c.open_jobs, 0);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON_LD }} />
      <div className="home-fold">
        <section className="hero">
          <div className="hero-copy">
            <p className="live-line">
              <span><strong><CountUp value={companies.length} /></strong> companies</span>
              <span className="live-sep" aria-hidden="true">·</span>
              <span><strong><CountUp value={open} /></strong> open postings</span>
              {changes > 0 && <span className="live-sep" aria-hidden="true">·</span>}
              {changes > 0 && <span><strong><CountUp value={changes} /></strong> changes this week</span>}
            </p>
            <h1 className="hero-title">The history behind job postings.</h1>
            <p className="hero-lede">
              Every edit, pay change, close and repost on public job boards, recorded and dated. Know which roles are
              moving, which are stuck, and when pay quietly changes.
            </p>
            <div className="btn-row btn-row-center">
              <Link href="/jobs" className="arrow-link arrow-link-lg">Browse jobs<span className="arrow" aria-hidden="true">→</span></Link>
            </div>
            <div className="hero-teams">
              <Link href="/pricing" className="arrow-link arrow-link-lg">Check pricing<span className="arrow" aria-hidden="true">→</span></Link>
            </div>
            <div className="ats-row">
              <span>Job boards we check:</span>
              <ul>
                {[["greenhouse", "Greenhouse", "https://www.greenhouse.com"], ["lever", "Lever", "https://www.lever.co"], ["ashby", "Ashby", "https://www.ashbyhq.com"], ["gem", "Gem", "https://www.gem.com"], ["workable", "Workable", "https://www.workable.com"], ["recruitee", "Recruitee", "https://recruitee.com"]].map(([k, n, href]) => (
                  <li key={k}><a href={href} target="_blank" rel="noopener noreferrer" aria-label={n} title={n}><Image src={`/ats/${k}.png`} alt="" width={20} height={20} unoptimized /></a></li>
                ))}
              </ul>
            </div>
          </div>
          <Suspense fallback={<div className="hero-card-slot" aria-hidden="true" />}>
            <Picks />
          </Suspense>
        </section>

        <section className="lanes-section bleed" aria-labelledby="lanes-title">
          <div className="section-intro center">
            <h2 id="lanes-title" className="h-section">Every company we track, checked every day</h2>
          </div>
          <LogoLanes lanes={pickLaneCompanies(companies)} />
          <Link href="/companies" className="arrow-link lanes-cta">See all companies<span className="arrow" aria-hidden="true">→</span></Link>
        </section>
      </div>

      <section className="features" aria-labelledby="features-title">
        <div className="section-intro">
          <h2 id="features-title" className="h-big">One record of every posting, read three ways.</h2>
          <p className="section-lede">Pick who you are to see what ReqCheck answers for you.</p>
        </div>
        <Features />
      </section>

      <section className="cta-band">
        <div className="cta-copy">
          <h2 className="h-big">The history starts the day we start watching.</h2>
          {BILLING_ENABLED && <p>Founding prices for Pro and Team, open to the first 25 members.</p>}
        </div>
        <div className="btn-row btn-row-center">
          <Link href="/pricing" className="arrow-link arrow-link-lg">See pricing<span className="arrow" aria-hidden="true">→</span></Link>
        </div>
      </section>
    </>
  );
}

async function Picks() {
  const data = await getHomePicks();
  if (!data) return null;
  return <HistoryCard week={data.week} picks={data.picks} />;
}
