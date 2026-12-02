import type { Metadata } from "next";
import { BILLING_ENABLED, SAVED_SEARCHES_ENABLED } from "@/lib/billing-config";
import { shareMeta } from "@/lib/share";
import Link from "next/link";
import { CORRECTIONS_EMAIL, PRIVACY_EMAIL } from "@/lib/site";
import { LegalDoc } from "../ui/legal-doc";

const TITLE = "Privacy policy";
const TOC: [string, string][] = [
  ["the-short-version", "The short version"],
  ["what-we-collect", "What we collect"],
  ["bot-checks", "Bot checks"],
  ["processors", "Who processes data for us"],
  ["job-data", "The job data on this site"],
  ["retention", "How long we keep things"],
  ["your-rights", "Your choices and rights"],
  ["children", "Children"],
  ["changes", "Changes"],
  ["contact", "Contact"],
];
const DESCRIPTION =
  "What ReqCheck collects, why, who processes it, and how to get it deleted.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/privacy" },
  ...shareMeta(TITLE, DESCRIPTION, "/privacy"),
};

// Plain-language policy. Keep it true to the code: if the site starts
// collecting something new (cookies, analytics, payments, public usernames), update
// this page and LEGAL_UPDATED in lib/site.ts in the same change.
export default function PrivacyPage() {
  const mail = <a href={`mailto:${PRIVACY_EMAIL}`}>{PRIVACY_EMAIL}</a>;
  return (
    <LegalDoc title={TITLE} toc={TOC}>
      <p className="doc-lede">
        ReqCheck (getreqcheck.com) shows the history of job postings from companies&apos; public job boards. You can
        use the whole site without an account; an account is optional. We collect very little about you, and we never sell it.
      </p>

      <h2 id="the-short-version">The short version</h2>
      <ul>
        <li>An account is optional. There is no advertising and there are no tracking cookies.</li>
        <li>If you log in, you use Google, GitHub or a one-time code we email you. There are no passwords, and we keep your email address and the username you choose.</li>
        <li>If you ask us to track a company, we keep only which job board you asked for, not who asked.</li>
        <li>We don&apos;t sell or rent personal information, and we don&apos;t share it for advertising.</li>
        <li>Email {mail} and we&apos;ll tell you what we hold about you or delete it.</li>
      </ul>

      <h2 id="what-we-collect">What we collect</h2>
      <h3>When you browse</h3>
      <p>
        If you don&apos;t log in, the site sets no cookies of its own, and it never runs ad or social-media trackers. Its fonts are served from our own
        domain. Like every website, our hosting provider (Cloudflare) handles your IP address, browser type and the
        pages you request. Cloudflare uses this to deliver the site, block abuse and enforce request limits. We
        also use Cloudflare Web Analytics, which counts page views without cookies and without identifying you.
      </p>

      <h3>When you create an account and log in</h3>
      <p>
        You can sign up with your Google or GitHub account, or with your email address. We never see your Google or
        GitHub password. Google or GitHub tells our sign-in provider (Supabase) your email address and the basic
        profile details your account shares, such as your name and profile picture. If you use your email address
        instead, we email you a one-time code to type in. The code works once and expires; that email is sent through
        Resend, our email delivery service. We also send a small number of account emails (see &ldquo;Teams and
        notifications&rdquo; and &ldquo;Email alerts&rdquo; below). We send no newsletters or marketing. There are no ReqCheck passwords. If you
        log in different ways with the same email address, they all lead to the same account. We keep the sign-in
        record so you stay logged in and so we can recognize you next time. We also store the username you choose, when you first signed up, when you
        ticked the box agreeing to the Terms and Privacy policy (and which version), and when you last changed your username. Your username isn&apos;t shown to other people today. If that changes, we&apos;ll
        say so here first. To keep the site fair, we may refuse usernames that impersonate a company or are reserved,
        and you can change yours once every 30 days. A company&apos;s name can be taken only by someone logged in with
        an email address at that company; for this we look at the part of your email address after the @.
      </p>
      <p>
        While you&apos;re logged in, the site uses a sign-in cookie (needed to keep you logged in) and a small cookie
        that remembers which way you logged in last (Google, GitHub or email code), so we can mark it &quot;Last
        used&quot; on the login page. The second one lasts a year and contains nothing else. Neither cookie is used for advertising or
        tracking. Logging out ends your session; the provider cookie stays so the login page can still mark your last
        choice, and you can delete it in your browser. Sign-ups that are never finished (no username chosen) are
        deleted.
      </p>

      <h3>When you check a job link</h3>
      <p>
        The link you paste is read on our server to work out which company and posting it points to. We never visit
        that link, and we don&apos;t save the links people check. The link is part of the page address, so it can
        appear in our hosting provider&apos;s short-term logs and page cache.
      </p>

      <h3>When you ask us to track a company</h3>
      <p>
        We store the job board (for example &quot;greenhouse/acme&quot;), how many times it has been requested, and
        when. Nothing about who asked. A Cloudflare Turnstile check runs first to keep bots out; see below.
      </p>
      <p>
        On the Companies page you can also request a company by name. You don&apos;t need an account. The company name
        and the optional description you type are emailed to us through Resend and are not stored on the site. We
        don&apos;t ask for your name or email, and we don&apos;t send them with the request.
      </p>

      <h3>When you ask a question about a posting</h3>
      <p>
        Your question and the facts we hold about that one posting (title, pay, change history and similar) are sent
        to an AI provider, Google (Gemini) or, when Google is unavailable, OpenAI, to write the answer. We don&apos;t
        save your question or the answer, and we don&apos;t send your IP address or anything else about you to them.
        A Cloudflare Turnstile check runs first. Please don&apos;t type personal information into the question box.
      </p>

      <h3>Teams and notifications</h3>
      <p>
        If you are logged in, you have a Notifications page. We keep a short list there for you: a welcome note, team
        invites you receive, notes when you join a team, and a note when a plan starts. Nobody else can see your
        notifications. A team owner can invite someone by typing their email address. We then send that address one
        email through Resend: if it belongs to a ReqCheck account, the email tells them to check their Notifications;
        if not, it contains a personal link to join. An invite expires after 7 days. A declined or revoked invite is
        deleted; an accepted or expired one stays in our records until you ask us to delete it. The team owner sees
        which addresses have open invites. We don&apos;t tell
        the owner whether an address already has an account. An invite is only usable by the person who logs in with
        the invited address. If you got an invite you didn&apos;t expect, ignore the email or write to {mail}.
      </p>

      <h3>When you follow a role or a company</h3>
      <p>
        If you are logged in, you can follow up to 25 job postings and 5 companies (more on paid plans). We store which ones you follow and
        when you started, linked to your account, and when you last opened your Notifications or Dashboard, so we can
        show what changed since then. Only you can see what you follow. We don&apos;t tell the companies. We email
        you about what you follow only if you turn on email alerts (below). Unfollowing deletes the entry; deleting
        your account deletes all of them.
      </p>

      <h3 id="email-alerts">Email alerts</h3>
      <p>
        Email alerts are off until you turn them on in Account, under Email alerts. When on, we email your account
        address a daily or weekly summary of changes to the companies and roles you follow: new postings, reposts,
        closed postings, pay changes and title changes. We send nothing on a day with no changes, and each change is
        emailed once. To do this we keep your setting (off, daily or weekly), the time up to which we have already
        reported changes, the time of the last email, and a random code that makes the links in the email work
        without logging in. Every email has links to change the setting or turn alerts off in one click. We send
        these emails through Resend, and they contain no advertising or tracking pixels. Alert emails show the
        companies&apos; logos and our marker icons as images loaded from our own site, so our servers see a normal
        image request when you open one. Turning alerts off stops them straight away.
      </p>

      {BILLING_ENABLED && (
        <>
          <h3 id="payments">Payments</h3>
          <p>
            If you subscribe to a paid plan, Stripe collects and stores your card and billing details. We never see or store
            your card number. We keep the Stripe customer and subscription IDs, your plan, its status and its trial and
            renewal dates, so we can show you your plan and give you the right features. Stripe also sends us the
            events about your subscription (such as a payment, a cancellation or a plan change), which we keep as a
            record. We keep a note of which email addresses, and which card fingerprints (an opaque code Stripe gives each card, not the card number), have already used a free period, so each gets one.
          </p>
        </>
      )}

      <h3 id="api-keys">API keys</h3>
      <p>
        Team plan owners can create API keys in Account. We store the key&apos;s name you chose, a one-way hash of the
        key (never the key itself), its first characters so you can recognise it, who created it, and when it was
        created, last used and revoked. For each organization we keep daily and per-minute request counts to apply the
        limits. We don&apos;t keep a log of what you requested or the contents of requests, and the API uses no cookies.
        We send nothing new to anyone else.
      </p>

      <h3 id="export-quota">CSV, API and webhook row counts</h3>
      <p>
        To apply the row limits of your plan, we keep for your organization a list of which postings (by internal ID)
        were counted, through which channel (CSV, API or webhook) and when, kept for 90 days. For each CSV download we
        also keep who made it, when, the search it came from, and how many rows it asked for and counted, for 90 days.
        On a trial, if the rows used in a short time or the number of companies in them is unusually high, we note it
        so we can look at the account ourselves; this never blocks anything by itself. The link to each posting in a CSV
        file ends in a short code (ref=) made from your account ID with a secret key, so a file that is republished
        can be traced to the account that downloaded it. The code cannot be turned back into your account ID without
        the key. We send nothing new to anyone else.
      </p>

      <h3 id="webhooks">Webhooks</h3>
      <p>
        Team plan owners can add webhook endpoints in Account. We store the endpoint&apos;s name and URL you chose,
        the events and companies you picked, a secret used to sign each delivery, its status, who created it and
        when. For each delivery we keep the time, how many events it carried, the HTTP status your endpoint answered
        with and the attempt number, for 30 days. What we send is job-change facts from public job boards
        (company, posting title, location, date, link to the original) and nothing about you. We don&apos;t keep
        what your endpoint answers beyond the status code. We send an email to the organization&apos;s owners if an
        endpoint is paused after repeated failures. If you choose the Slack format, the message goes to the Slack address you gave us. No new cookies, and nothing new goes to anyone else.
      </p>

      {SAVED_SEARCHES_ENABLED && <>
      <h3>When you save a search</h3>
      <p>
        On a paid plan you can save a job search. We store the name you give it, its filters (keywords, location, the
        companies you hide and the other choices) and when you saved it, linked to your account. Only you can see it.
        It&apos;s deleted when you delete it or when your account is deleted. Each saved search has an alert switch (on
        by default): if you have turned on email alerts, the email also lists new postings that match it. Nothing else is
        stored for this, and nothing goes to anyone else.
      </p>
      </>}

      <h3>If you joined our earlier waitlist</h3>
      <p>
        We no longer run a waitlist and nothing new is added to it. If you signed up before it closed, we still hold what
        you typed in (email address, the plan you picked, your role, and any optional name, company or notes). We use it
        only to tell you about ReqCheck plans, never for newsletters. Email {mail} and we&apos;ll delete your entry, or
        reply to any email from us to stop hearing from us.
      </p>

      <h3>When you email us</h3>
      <p>
        If you write to {mail} or <a href={`mailto:${CORRECTIONS_EMAIL}`}>{CORRECTIONS_EMAIL}</a>, we keep the
        email so we can answer it and fix what you reported.
      </p>

      <h2 id="bot-checks">Bot checks (Cloudflare Turnstile)</h2>
      <p>
        The &quot;request this company&quot; button, the question box and email login use Cloudflare
        Turnstile to tell people from bots. Turnstile looks at signals from your browser and, when you submit, your
        IP address goes to Cloudflare to verify the check (for email login, our sign-in provider Supabase does the
        verifying). We don&apos;t store your IP address. Cloudflare&apos;s handling is described in its{" "}
        <a href="https://www.cloudflare.com/turnstile-privacy-policy/">Turnstile privacy addendum</a>.
      </p>

      <h3 id="slack-alerts">Slack alerts</h3>
      <p>
        Pro and Team accounts can add a Slack Incoming Webhook address in Account, under Alerts. We store that address
        (it works like a password for posting to your channel, so we never show it back to you) and whether you also
        want the email. The same daily or weekly summary of what you follow is then posted to that channel through
        Slack. We post only the summary text, with links to our pages and the original postings. If Slack refuses five
        posts in a row we pause Slack alerts until you save the address again. Removing the address deletes it
        straight away; it is also deleted with your account.
      </p>

      <h2 id="processors">Who processes data for us</h2>
      <ul>
        <li><b>Cloudflare</b>: hosting, content delivery, security, bot checks and cookie-free analytics.</li>
        <li><b>Supabase</b> (servers in the United States): the database that holds tracking requests and accounts, and the service that signs you in.</li>
        <li><b>Resend</b>: delivers the one-time login codes, team-invite emails and, if you turn them on, email alerts.</li>
        {BILLING_ENABLED && <li><b>Stripe</b>: takes card payments for paid plans and handles card details under its own privacy policy.</li>}
        <li><b>Google and GitHub</b>: if you choose to sign in with them, they confirm who you are to us and handle that sign-in under their own privacy policies.</li>
        <li><b>Google Workspace</b>: our email.</li>
        <li><b>Google (Gemini) and OpenAI</b>: write the answers to questions about a posting (see above).</li>
      </ul>
      <p>
        Each processes data only to provide its service to us. Data may be processed in the United States and other
        countries where these providers operate.
      </p>

      <h2 id="job-data">The job data on this site</h2>
      <p>
        The postings we show come from companies&apos; public job boards (Greenhouse, Lever and Ashby). We show titles,
        locations, teams, pay ranges, dates and changes, not full job descriptions. Postings sometimes name a recruiter
        or hiring manager. If your name appears in something we show and you want it removed, email {mail} and
        we&apos;ll take it down.
      </p>

      <h2 id="retention">How long we keep things</h2>
      <ul>
        <li>Account details (email, username, sign-in record): until you ask us to delete your account. Email {mail} and we&apos;ll delete it.</li>
        <li>Notifications, team membership and what you follow: until your account is deleted (or, for a follow, until you unfollow).</li>
        <li>API keys: the hash and details until the key&apos;s organization or your account is deleted. Daily request counts: as long as the organization exists. Per-minute counts: deleted within about an hour.</li>
        <li>Webhooks: the endpoint and its secret until you delete it or its organization or your account is deleted. Delivery records: deleted after 30 days.</li>
        <li>Slack alert address: until you remove it or your account is deleted.</li>
        <li>Email alert settings: until your account is deleted. Turning alerts off keeps only the setting.</li>
        {BILLING_ENABLED && <li>Billing records (Stripe IDs, plan, status, dates and the subscription events Stripe sends): while your account or organization exists, and as long as the law requires us to keep payment records. Stripe keeps card and invoice data under its own policy.</li>}
        <li>Earlier waitlist details: until you ask us to delete them, and in any case within 12 months of December 6, 2026 if you haven&apos;t subscribed.</li>
        <li>Tracking requests: as long as they help us decide which companies to add. They contain no personal information. Company requests sent from the Companies page live in our email inbox for as long as we need them to decide.</li>
        <li>Emails: as long as needed to handle what you asked.</li>
      </ul>

      <h2 id="your-rights">Your choices and rights</h2>
      <p>
        Wherever you live, you can ask us what personal information we hold about you, ask us to correct or delete it,
        delete your account, or ask us to stop emailing you. Email {mail}; we answer within 30 days. Depending on where you live (for
        example the EU, UK or California) you may have further rights under local law, including the right to complain
        to a data protection authority. We don&apos;t sell or share personal information as those laws define it.
      </p>

      <h2 id="children">Children</h2>
      <p>ReqCheck is for job seekers and hiring professionals. It is not meant for children under 16, and we don&apos;t knowingly collect their information.</p>

      <h2 id="changes">Changes</h2>
      <p>
        If we change this policy, we&apos;ll update the date at the top. If a change affects how we use your data in a
        meaningful way, we&apos;ll email you first.
      </p>

      <h2 id="contact">Contact</h2>
      <p>Questions or requests: {mail}. See also our <Link href="/terms">terms of use</Link>.</p>
    </LegalDoc>
  );
}
