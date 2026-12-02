import type { Metadata } from "next";
import { shareMeta } from "@/lib/share";
import Link from "next/link";
import { CORRECTIONS_EMAIL, LEGAL_UPDATED, PRIVACY_EMAIL } from "@/lib/site";

const TITLE = "Privacy policy";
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
    <article className="legal">
      <h1>Privacy policy</h1>
      <p className="muted">Last updated {LEGAL_UPDATED}</p>

      <p className="lede">
        ReqCheck (getreqcheck.com) shows the history of job postings from companies&apos; public job boards. You can
        use the whole site without an account; an account is optional. We collect very little about you, and we never sell it.
      </p>

      <h2>The short version</h2>
      <ul>
        <li>An account is optional. There is no advertising and there are no tracking cookies.</li>
        <li>If you log in, you use Google, GitHub or a one-time code we email you. There are no passwords, and we keep your email address and the username you choose.</li>
        <li>If you join the waitlist, we keep the details you type in and use them only to tell you about ReqCheck plans.</li>
        <li>If you ask us to track a company, we keep only which job board you asked for, not who asked.</li>
        <li>We don&apos;t sell or rent personal information, and we don&apos;t share it for advertising.</li>
        <li>Email {mail} and we&apos;ll tell you what we hold about you or delete it.</li>
      </ul>

      <h2>What we collect</h2>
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
        Resend, our email delivery service, and is the only email this sends. There are no ReqCheck passwords. If you
        log in different ways with the same email address, they all lead to the same account. We keep the sign-in
        record so you stay logged in and so we can recognize you next time. We also store the username you choose, when you first signed up, and when you
        last changed your username. Your username isn&apos;t shown to other people today. If that changes, we&apos;ll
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

      <h3>When you ask a question about a posting</h3>
      <p>
        Your question and the facts we hold about that one posting (title, pay, change history and similar) are sent
        to an AI provider, Google (Gemini) or, when Google is unavailable, OpenAI, to write the answer. We don&apos;t
        save your question or the answer, and we don&apos;t send your IP address or anything else about you to them.
        A Cloudflare Turnstile check runs first. Please don&apos;t type personal information into the question box.
      </p>

      <h3>When you join the waitlist</h3>
      <p>
        We store your email address, the plan you picked, what you do (the role you chose), and anything optional you
        type in: your name, company and what you&apos;d use ReqCheck for. We use this only to email you about ReqCheck
        plans and the founding-member offer, and to understand which plans people want. No newsletters unless you ask
        for them. To stop hearing from us, reply to any email or write to {mail}.
      </p>

      <h3>When you email us</h3>
      <p>
        If you write to {mail} or <a href={`mailto:${CORRECTIONS_EMAIL}`}>{CORRECTIONS_EMAIL}</a>, we keep the
        email so we can answer it and fix what you reported.
      </p>

      <h2>Bot checks (Cloudflare Turnstile)</h2>
      <p>
        The waitlist form, the &quot;request this company&quot; button, the question box and email login use Cloudflare
        Turnstile to tell people from bots. Turnstile looks at signals from your browser and, when you submit, your
        IP address goes to Cloudflare to verify the check (for email login, our sign-in provider Supabase does the
        verifying). We don&apos;t store your IP address. Cloudflare&apos;s handling is described in its{" "}
        <a href="https://www.cloudflare.com/turnstile-privacy-policy/">Turnstile privacy addendum</a>.
      </p>

      <h2>Who processes data for us</h2>
      <ul>
        <li><b>Cloudflare</b>: hosting, content delivery, security, bot checks and cookie-free analytics.</li>
        <li><b>Supabase</b> (servers in the United States): the database that holds waitlist sign-ups, tracking requests and accounts, and the service that signs you in.</li>
        <li><b>Resend</b>: delivers the one-time login codes if you log in with your email address.</li>
        <li><b>Google and GitHub</b>: if you choose to sign in with them, they confirm who you are to us and handle that sign-in under their own privacy policies.</li>
        <li><b>Google Workspace</b>: our email.</li>
        <li><b>Google (Gemini) and OpenAI</b>: write the answers to questions about a posting (see above).</li>
      </ul>
      <p>
        Each processes data only to provide its service to us. Data may be processed in the United States and other
        countries where these providers operate.
      </p>

      <h2>The job data on this site</h2>
      <p>
        The postings we show come from companies&apos; public job boards (Greenhouse, Lever and Ashby). We show titles,
        locations, teams, pay ranges, dates and changes, not full job descriptions. Postings sometimes name a recruiter
        or hiring manager. If your name appears in something we show and you want it removed, email {mail} and
        we&apos;ll take it down.
      </p>

      <h2>How long we keep things</h2>
      <ul>
        <li>Account details (email, username, sign-in record): until you ask us to delete your account. Email {mail} and we&apos;ll delete it.</li>
        <li>Waitlist details: until you ask us to delete them. If paid plans launch and you don&apos;t sign up, we delete your entry within 12 months of launch.</li>
        <li>Tracking requests: as long as they help us decide which companies to add. They contain no personal information.</li>
        <li>Emails: as long as needed to handle what you asked.</li>
      </ul>

      <h2>Your choices and rights</h2>
      <p>
        Wherever you live, you can ask us what personal information we hold about you, ask us to correct or delete it,
        delete your account, or ask us to stop emailing you. Email {mail}; we answer within 30 days. Depending on where you live (for
        example the EU, UK or California) you may have further rights under local law, including the right to complain
        to a data protection authority. We don&apos;t sell or share personal information as those laws define it.
      </p>

      <h2>Children</h2>
      <p>ReqCheck is for job seekers and hiring professionals. It is not meant for children under 16, and we don&apos;t knowingly collect their information.</p>

      <h2>Changes</h2>
      <p>
        If we change this policy, we&apos;ll update the date at the top. If a change affects waitlist members in a
        meaningful way, we&apos;ll email them first.
      </p>

      <h2>Contact</h2>
      <p>Questions or requests: {mail}. See also our <Link href="/terms">terms of use</Link>.</p>
    </article>
  );
}
