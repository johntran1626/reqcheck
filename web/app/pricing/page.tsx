import type { Metadata } from "next";
import { shareMeta } from "@/lib/share";
import Link from "next/link";
import { WaitlistForm } from "./waitlist-form";
import { FOUNDING_OFFER, PLAN_CHOICES, PLANS } from "@/lib/waitlist";
import { turnstileSiteKey } from "@/lib/turnstile";

const TITLE = "Pricing for hiring alerts, exports and an API";
const DESCRIPTION =
  "Every change to every job posting at venture-backed tech companies, recorded daily. Free to browse; Pro ($49) and Team ($149) plans add alerts, exports and an API. Founding members get 2 months free.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/pricing" },
  ...shareMeta(TITLE, DESCRIPTION, "/pricing"),
};

export default async function PricingPage({ searchParams }: PageProps<"/pricing">) {
  const raw = (await searchParams).plan;
  const wanted = Array.isArray(raw) ? raw[0] : raw;
  const defaultPlan = PLAN_CHOICES.some((p) => p.id === wanted) ? wanted! : "pro";
  const siteKey = await turnstileSiteKey();

  return (
    <>
      <div className="page-head">
        <h1>Pricing</h1>
        <p className="lede">
          Browsing is free. Paid plans are for recruiters
          and investors who want us to watch postings for them, with alerts when something changes, lists across many
          companies and the data in their own tools.
        </p>
      </div>
      <div className="founding">
        <b>{FOUNDING_OFFER.title}.</b> {FOUNDING_OFFER.text}{" "}
        <a href="#waitlist">Join the waitlist</a>.
      </div>

      <div className="plans">
        {PLANS.map((p) => (
          <section key={p.id} className={`plan${p.id === "pro" ? " plan-featured" : ""}`}>
            <h2>{p.name}</h2>
            <p className="plan-for muted">{p.forWho}</p>
            <p className="plan-price">
              {p.price}<span className="muted">{p.per}</span>
            </p>
            <p className="plan-annual muted small">{p.annual ?? " "}</p>
            <ul>
              {p.features.map((f) => <li key={f}>{f}</li>)}
            </ul>
            {p.id === "free"
              ? <Link href="/" className="plan-cta plan-cta-plain">Start browsing</Link>
              : <Link href={`/pricing?plan=${p.id}#waitlist`} className="plan-cta btn-ink">Join the waitlist</Link>}
          </section>
        ))}
      </div>

      <section id="waitlist" className="outline-card waitlist">
        {siteKey
          ? <WaitlistForm key={defaultPlan} siteKey={siteKey} defaultPlan={defaultPlan} />
          : (
            <>
              <h2 className="display-sm">Join the waitlist</h2>
              <p className="muted">The waitlist form isn&apos;t available right now. Please try again later.</p>
            </>
          )}
      </section>

      <section className="faq">
        <h2>Questions</h2>
        <div className="faq-grid">
          <div className="soft-card">
            <h3>Why pay when browsing is free?</h3>
            <p>
              Free is for looking something up. Paid plans do the watching for you, with daily alerts when a posting
              matches your search, ready-made lists of long-open and reposted roles, CSV export, and the companies you
              name added to daily tracking.
            </p>
          </div>
          <div className="soft-card">
            <h3>What do I get that a job board doesn&apos;t show?</h3>
            <p>
              History. A job board only shows today&apos;s posting. We keep every version since we started tracking
              each company, so you can see what changed, when, and how long a role has been open. It all comes from
              each company&apos;s own public job board, and every change is dated.
            </p>
          </div>
          <div className="soft-card">
            <h3>Can I help decide what gets built?</h3>
            <p>
              Yes. The form asks what you would track, and we read every answer. The first alerts and lists will be
              built around what recruiters and investors ask for.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
