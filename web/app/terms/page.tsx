import type { Metadata } from "next";
import { shareMeta } from "@/lib/share";
import Link from "next/link";
import { CORRECTIONS_EMAIL, LEGAL_UPDATED, PRIVACY_EMAIL } from "@/lib/site";

const TITLE = "Terms of use";
const DESCRIPTION =
  "The terms for using ReqCheck: what the data is, what it isn't, and fair use of the site.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/terms" },
  ...shareMeta(TITLE, DESCRIPTION, "/terms"),
};

// Plain-language terms for the free site, accounts and the waitlist. Paid plans will
// need their own terms before anyone is charged.
export default function TermsPage() {
  return (
    <article className="legal">
      <h1>Terms of use</h1>
      <p className="muted">Last updated {LEGAL_UPDATED}</p>

      <p className="lede">
        These terms cover your use of ReqCheck (getreqcheck.com). By using the site you agree to them. If you
        don&apos;t agree, please don&apos;t use the site.
      </p>

      <h2>What ReqCheck is</h2>
      <p>
        ReqCheck checks companies&apos; public job boards every day and records what they post, change, close and
        repost. The site shows those records: dates, titles, locations, pay ranges and changes. Some details (such as
        pay ranges, level and remote or onsite) are read from the posting text by software and can be wrong.
      </p>

      <h2>Facts, not verdicts</h2>
      <p>
        Everything on ReqCheck describes what appeared on a public job board and when. It is not a judgment of any
        company, posting or person. A role that stays open a long time, gets reposted or changes pay can be entirely
        ordinary. Nothing on the site is career, legal, financial or investment advice. Make your own decisions, and
        check the original posting, which we always link to.
      </p>

      <h2>Accuracy</h2>
      <p>
        We work hard to get the data right, but job boards change, our software makes mistakes, and our history only
        starts on the date we began tracking a company (shown on its page). If something is wrong, please tell us at{" "}
        <a href={`mailto:${CORRECTIONS_EMAIL}`}>{CORRECTIONS_EMAIL}</a> and we&apos;ll fix it.
      </p>

      <h2>No affiliation</h2>
      <p>
        ReqCheck is independent. We are not affiliated with, endorsed by or sponsored by the companies shown on the
        site or by Greenhouse, Lever or Ashby. Company names, logos and trademarks belong to their owners and are used only
        to identify whose postings are shown. Job postings belong to the companies that published them.
      </p>

      <h2>Accounts</h2>
      <p>
        You don&apos;t need an account to use ReqCheck. If you create one, you sign in with Google, GitHub or a one-time code
        sent to your email address, and choose a username (3 to 20 letters, numbers or underscores). Anyone who can
        read your email can log in as you, so keep that email account secure. You&apos;re responsible for what happens
        under your account, and you must be old enough to agree to these terms where you live (at least 16). Your username
        mustn&apos;t impersonate a person or company, and we may refuse, reserve or change usernames, including the
        names of companies shown on the site and names we hold for other people. You can change your username once every 30 days. We may suspend or
        remove accounts that break these terms. To delete your account, email{" "}
        <a href={`mailto:${PRIVACY_EMAIL}`}>{PRIVACY_EMAIL}</a>.
      </p>

      <h2>Fair use of the site</h2>
      <p>You may browse, search and share links to ReqCheck freely. Please don&apos;t:</p>
      <ul>
        <li>copy the site&apos;s data in bulk with scrapers, bots or other automated tools, or get around our request limits or bot checks (for data access, see <Link href="/pricing">pricing</Link>);</li>
        <li>create accounts by automated means, or in the name of someone else or of a company you don&apos;t represent;</li>
        <li>use the site to harass, discriminate against or target any person;</li>
        <li>interfere with the site, probe it for weaknesses without our permission, or try to reach data that isn&apos;t shown to you;</li>
        <li>suggest that ReqCheck says a posting or company is fake, a scam or dishonest. We don&apos;t say that.</li>
      </ul>
      <p>We may block access that breaks these rules.</p>

      <h2>Waitlist and founding-member offer</h2>
      <p>
        Paid plans aren&apos;t available yet. Joining the waitlist is free and doesn&apos;t commit you to anything. The
        founding-member offer described on the <Link href="/pricing">pricing page</Link> applies to people on the
        waitlist when paid plans launch. Paid plans will come with their own terms, which you&apos;ll see before you
        are ever charged. We won&apos;t charge you for joining the waitlist.
      </p>

      <h2>Our content</h2>
      <p>
        The site&apos;s design, text, and the way we compile, organize and summarize posting histories belong to
        ReqCheck. Short quotes with a link back to the page are welcome.
      </p>

      <h2>No warranty</h2>
      <p>
        The site is provided &quot;as is&quot; and &quot;as available&quot;, without warranties of any kind, including
        accuracy, completeness, availability or fitness for a particular purpose. We may change, pause or stop any part
        of the site at any time.
      </p>

      <h2>Limitation of liability</h2>
      <p>
        To the fullest extent the law allows, ReqCheck is not liable for any indirect, incidental, special or
        consequential damages, or for lost profits, opportunities or data, arising from your use of the site or
        reliance on its data. Our total liability for any claim about the site is limited to US$100. Some places
        don&apos;t allow these limits, so they may not all apply to you.
      </p>

      <h2>Changes to these terms</h2>
      <p>
        We may update these terms. The date at the top shows the latest version. Using the site after a change means
        you accept the updated terms.
      </p>

      <h2>Contact</h2>
      <p>
        Questions: <a href={`mailto:${PRIVACY_EMAIL}`}>{PRIVACY_EMAIL}</a>. How we handle personal information is
        described in our <Link href="/privacy">privacy policy</Link>.
      </p>
    </article>
  );
}
