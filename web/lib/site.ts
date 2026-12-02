// The one public address (www redirects here; workers.dev is off).
export const SITE_URL = "https://getreqcheck.com";

// Default page title and description (layout, home page, link previews).
export const SITE_TITLE = "ReqCheck — Job Posting History, Edits & Reposts";
export const SITE_DESCRIPTION =
  "Job postings tracked daily from company career boards: how long roles stay open, reposts, pay ranges and every change.";

// "Report a correction" on job pages (an email alias).
export const CORRECTIONS_EMAIL = "corrections@getreqcheck.com";

// Privacy and data requests (/privacy, /terms). Also a Workspace alias.
export const PRIVACY_EMAIL = "privacy@getreqcheck.com";

// Date shown on /privacy and /terms. Change it whenever either page changes.
export const LEGAL_UPDATED = "December 7, 2026";

// Stored with each sign-up's "I agree" tick (profiles.terms_version). Set it to the
// ISO date of LEGAL_UPDATED whenever the Terms change in a way people must re-accept.
export const TERMS_VERSION = "2026-12-07";

// Live ATS providers that have a display name and /ats/<provider>.png logo.
export const ATS_NAME: Record<string, string> = {
  greenhouse: "Greenhouse",
  lever: "Lever",
  ashby: "Ashby",
  gem: "Gem",
  workable: "Workable",
  recruitee: "Recruitee",
};
