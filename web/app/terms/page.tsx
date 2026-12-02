import type { Metadata } from "next";
import { shareMeta } from "@/lib/share";
import Link from "next/link";
import { BILLING_ENABLED } from "@/lib/billing-config";
import { CORRECTIONS_EMAIL, PRIVACY_EMAIL } from "@/lib/site";
import { LegalDoc } from "../ui/legal-doc";

const TITLE = "Terms of use";
const TOC_ALL: [string, string][] = [
  ["what-reqcheck-is", "What ReqCheck is"],
  ["facts-not-verdicts", "Facts, not verdicts"],
  ["accuracy", "Accuracy"],
  ["no-affiliation", "No affiliation"],
  ["accounts", "Accounts"],
  ["fair-use", "Fair use of the site"],
  ["api", "API"],
  ["webhooks", "Webhooks"],
  ["paid-plans", "Paid plans and billing"],
  ["our-content", "Our content"],
  ["no-warranty", "No warranty"],
  ["liability", "Limitation of liability"],
  ["changes", "Changes to these terms"],
  ["contact", "Contact"],
];
// Paid-plan terms show only while billing is on.
const TOC = TOC_ALL.filter(([id]) => (id === "paid-plans" ? BILLING_ENABLED : true));
const DESCRIPTION =
  "The terms for using ReqCheck: what the data is, what it isn't, and fair use of the site.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/terms" },
  ...shareMeta(TITLE, DESCRIPTION, "/terms"),
};

// Plain-language terms for the free site, accounts and paid plans.
export default function TermsPage() {
  return (
    <LegalDoc title={TITLE} toc={TOC}>
      <p className="doc-lede">
        These terms cover your use of ReqCheck (getreqcheck.com). By using the site you agree to them. If you
        don&apos;t agree, please don&apos;t use the site.
      </p>

      <h2 id="what-reqcheck-is">What ReqCheck is</h2>
      <p>
        ReqCheck checks companies&apos; public job boards every day and records what they post, change, close and
        repost. The site shows those records: dates, titles, locations, pay ranges and changes. Some details (such as
        pay ranges, level and remote or onsite) are read from the posting text by software and can be wrong.
      </p>

      <h2 id="facts-not-verdicts">Facts, not verdicts</h2>
      <p>
        Everything on ReqCheck describes what appeared on a public job board and when. It is not a judgment of any
        company, posting or person. A role that stays open a long time, gets reposted or changes pay can be entirely
        ordinary. Nothing on the site is career, legal, financial or investment advice. Make your own decisions, and
        check the original posting, which we always link to.
      </p>

      <h2 id="accuracy">Accuracy</h2>
      <p>
        We work hard to get the data right, but job boards change, our software makes mistakes, and our history only
        starts on the date we began tracking a company (shown on its page). If something is wrong, please tell us at{" "}
        <a href={`mailto:${CORRECTIONS_EMAIL}`}>{CORRECTIONS_EMAIL}</a> and we&apos;ll fix it.
      </p>

      <h2 id="no-affiliation">No affiliation</h2>
      <p>
        ReqCheck is independent. We are not affiliated with, endorsed by or sponsored by the companies shown on the
        site or by Greenhouse, Lever or Ashby. Company names, logos and trademarks belong to their owners and are used only
        to identify whose postings are shown. Job postings belong to the companies that published them.
      </p>

      <h2 id="accounts">Accounts</h2>
      <p>
        You don&apos;t need an account to use ReqCheck. If you create one, you sign in with Google, GitHub or a one-time code
        sent to your email address, and choose a username (3 to 20 letters, numbers or underscores). On that last step you tick a box to agree to these terms and the Privacy policy, and we keep the date of the tick and which version you saw. Anyone who can
        read your email can log in as you, so keep that email account secure. You&apos;re responsible for what happens
        under your account, and you must be old enough to agree to these terms where you live (at least 16). Your username
        mustn&apos;t impersonate a person or company, and we may refuse, reserve or change usernames, including the
        names of companies shown on the site and names we hold for other people. You can change your username once every 30 days. We may suspend or
        remove accounts that break these terms. To delete your account, email{" "}
        <a href={`mailto:${PRIVACY_EMAIL}`}>{PRIVACY_EMAIL}</a>.
      </p>
      <p>
        Email alerts are optional and off until you turn them on in Account. They list changes to the companies and roles you follow, taken
        from the companies&apos; public job boards, and are not a guarantee that every change is reported or reported on time. You can turn them
        off at any time from the link in any alert email. Slack alerts (Pro and Team) carry the same summary to a Slack channel you
        choose; you are responsible for that channel and who can read it, and you can remove it at any time in Account.
      </p>

      <h2 id="fair-use">Fair use of the site</h2>
      <p>You may browse, search and share links to ReqCheck freely. Please don&apos;t:</p>
      <ul>
        <li>copy the site&apos;s data in bulk with scrapers, bots or other automated tools, or get around our request limits or bot checks (for data access, see <Link href="/pricing">pricing</Link>);</li>
        <li>create accounts by automated means, or in the name of someone else or of a company you don&apos;t represent;</li>
        <li>use the site to harass, discriminate against or target any person;</li>
        <li>interfere with the site, probe it for weaknesses without our permission, or try to reach data that isn&apos;t shown to you;</li>
        <li>suggest that ReqCheck says a posting or company is fake, a scam or dishonest. We don&apos;t say that.</li>
      </ul>
      <p>We may block access that breaks these rules.</p>

      <h2 id="export-limits">Download limits</h2>
      <p>
        CSV downloads, API responses and webhook events draw from one row allowance per organization, shown in
        Account under CSV exports. A trial has a total allowance; paid plans have a monthly one, with limits per
        download, per day and per month. A posting you already received in the last 30 days is not counted again.
        A download that does not fit your remaining allowance is refused, not cut short. The paid allowance starts
        once your first payment has gone through. Don&apos;t split, share or rotate accounts to get around these limits.
        Links in a CSV file carry a short code tied to your account; don&apos;t remove it to republish the file.
      </p>

      <h2 id="api">API</h2>
      <p>
        The read-only API (<Link href="/docs/api">documentation</Link>) is part of the Team plan and uses keys
        created in Account. Keep your keys private: you are responsible for requests made with them, and you can
        revoke a key at any time. Stay within the published limits (requests per day and per minute) and don&apos;t
        share keys between organizations or work around the limits. You may use API data inside your own products
        and workflows, but when you show it, show it as what it is: facts with dates, sourced from the company&apos;s
        public job board, with a link to the original posting. Don&apos;t resell or republish the data as a
        competing dataset, and don&apos;t present it as saying a posting or company is fake, a scam or dishonest.
        We may revoke keys that break these terms, and may change limits or endpoints with notice on the
        documentation page.
      </p>

      <h2 id="webhooks">Webhooks</h2>
      <p>
        Webhooks (<Link href="/docs/api#webhooks">documentation</Link>) are part of the Team plan. We send job-change
        facts to the HTTPS address you give us, as a batch after each scrape run, currently about once a day. Delivery
        is best effort: we retry failures, but we don&apos;t promise timing or that every delivery succeeds, and an
        event is only marked as delivered once your endpoint answers with a 2xx. We may pause an endpoint that keeps
        failing, or that points somewhere we can&apos;t safely send to. You are responsible for your endpoint and its
        security, including checking each delivery&apos;s signature and keeping your signing secret private. The
        same rules as the API apply to what you do with the data. With the Slack format, the message is posted to the Slack address you gave us and you are responsible for who can read that channel.
      </p>

      {BILLING_ENABLED ? (
        <>
          <h2 id="paid-plans">Paid plans and billing</h2>
          <p>
            Pro and Team are paid subscriptions, priced as shown on the <Link href="/pricing">pricing page</Link> when
            you subscribe. You pay by card through Stripe, which handles and stores your card details; we never see your
            card number. Plans renew automatically each month or year, whichever you chose, until you cancel.
          </p>
          <p>
            <b>Free start.</b> A new subscription begins with a 14-day free period. We ask for a card up front. You are not
            charged during the free period, and the first charge is the full plan price on the day it ends unless you
            cancel before then. Each email address, and each card, gets one free period; a second free period on the same card ends at once and the plan price is charged.
          </p>
          <p>
            <b>Founding prices.</b> Accounts that subscribe between December 6, 2026 and March 6, 2027 (end of day, UTC),
            or until the first 25 accounts have done so, whichever comes first, can take a founding price: Pro at $35 a
            month or $350 a year, and Team at $139 a month or $1,390 a year for the first 12 months, then $199 a month
            or $1,990 a year. The Pro founding price stays the same for as long as you stay subscribed to Pro without a
            gap. If a card payment fails you have 14 days to fix it and keep the price. If you cancel or move to Free,
            the founding price ends and a later subscription is at the regular price. Switching between monthly and
            yearly Pro keeps it. The offer does not restart after it closes.
          </p>
          <p>
            <b>What is free.</b> Without a paid plan you can see each posting&apos;s changes from the last 30 days, follow up to 5
            companies, and use the public pages. Older changes, CSV export, and larger follow limits are part of the paid plans.
          </p>
          <p>
            <b>Cancelling.</b> You can cancel any time from Account, under billing. Your plan stays active until the end
            of the free period or the period you already paid for, and then stops. We don&apos;t refund the unused part
            of a period, with one exception: if you email us within 14 days of your first charge (monthly or yearly),
            we&apos;ll refund that charge in full. If you think you were charged by mistake, email{" "}
            <a href={`mailto:${PRIVACY_EMAIL}`}>{PRIVACY_EMAIL}</a> and we&apos;ll look at it.
          </p>
          <p>
            <b>Changing plans and prices.</b> You can switch between plans in Account. Changing during a free period
            keeps the same end date. The price you subscribe at stays the same for as long as you stay subscribed on that
            plan; a price change applies to new subscribers and we&apos;ll tell you by email before it could affect you.
            Taxes, if any, are added at checkout.
          </p>
          <p>
            <b>Teams.</b> A Team plan belongs to an organization. Its owner pays, invites members by email and can remove
            them. Members share the plan&apos;s seats, and a member who leaves or is removed loses access to the paid
            features.
          </p>
        </>
      ) : null}

      <h2 id="our-content">Our content</h2>
      <p>
        The site&apos;s design, text, and the way we compile, organize and summarize posting histories belong to
        ReqCheck. Short quotes with a link back to the page are welcome.
      </p>

      <h2 id="no-warranty">No warranty</h2>
      <p>
        The site is provided &quot;as is&quot; and &quot;as available&quot;, without warranties of any kind, including
        accuracy, completeness, availability or fitness for a particular purpose. We may change, pause or stop any part
        of the site at any time.
      </p>

      <h2 id="liability">Limitation of liability</h2>
      <p>
        To the fullest extent the law allows, ReqCheck is not liable for any indirect, incidental, special or
        consequential damages, or for lost profits, opportunities or data, arising from your use of the site or
        reliance on its data. Our total liability for any claim about the site is limited to US$100. Some places
        don&apos;t allow these limits, so they may not all apply to you.
      </p>

      <h2 id="changes">Changes to these terms</h2>
      <p>
        We may update these terms. The date at the top shows the latest version. Using the site after a change means
        you accept the updated terms.
      </p>

      <h2 id="contact">Contact</h2>
      <p>
        Questions: <a href={`mailto:${PRIVACY_EMAIL}`}>{PRIVACY_EMAIL}</a>. How we handle personal information is
        described in our <Link href="/privacy">privacy policy</Link>.
      </p>
    </LegalDoc>
  );
}
