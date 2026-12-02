// Link previews (Slack, iMessage, LinkedIn, X...). One static card image for
// the whole site (app/opengraph-image.png, built by brand/make_og.py); the
// page-specific facts go in the preview text. Same wording rules as the pages:
// dated facts and comparisons, never a verdict.
import type { Metadata } from "next";
import { fmtDate, fmtInt, fmtMoney, fmtPayRange } from "./format.ts";

type ShareJob = {
  title: string;
  company: { name: string };
  is_open: boolean;
  posted_at: string | null;
  closed_at: string | null;
  posting_age_days: number | null;
  context?: { pct_open_longer_than: number | null } | null;
  counts: { versions: number; prior_closed_postings: number };
  pay: { min_annual: number | null; max_annual: number | null; currency: string | null };
};

type ShareCompany = {
  name: string;
  stats: {
    open_jobs: number;
    median_open_age_days: number | null;
    pct_open_with_pay: number | null;
    median_usd_annual_pay_midpoint: number | null;
  } | null;
};

const plural = (n: number, one: string, many = `${one}s`) => `${fmtInt(n)} ${n === 1 ? one : many}`;

// Previews cut around 200 characters; facts come in order of importance.
function join(parts: (string | null | false)[]) {
  return parts.filter(Boolean).join(" ");
}

export function jobShareText(j: ShareJob): string {
  const days = j.posting_age_days === null ? null : Math.floor(j.posting_age_days);
  let age: string;
  if (!j.is_open) age = `Closed ${fmtDate(j.closed_at)}${days !== null ? ` after ${plural(days, "day")}` : ""}.`;
  else if (days === null) age = "Open.";
  else if (days < 1) age = `Posted ${fmtDate(j.posted_at)}.`;
  else {
    const pct = j.context?.pct_open_longer_than ?? null;
    const cmp = pct !== null && pct >= 10 ? `, longer than ${pct >= 100 ? "any other" : `${pct}% of`} open postings we track` : "";
    age = `Open ${plural(days, "day")} (since ${fmtDate(j.posted_at)})${cmp}.`;
  }
  const pay = fmtPayRange(j.pay.min_annual, j.pay.max_annual, j.pay.currency);
  const edits = j.counts.versions - 1;
  return join([
    age,
    pay && `Pay ${pay}.`,
    edits > 0 && `Edited ${plural(edits, "time")}.`,
    j.counts.prior_closed_postings > 0 && `${plural(j.counts.prior_closed_postings, "earlier posting")} of this role closed.`,
    `Source: ${j.company.name}'s public job board.`,
  ]);
}

export function companyShareText(c: ShareCompany): string {
  const s = c.stats;
  if (!s || s.open_jobs === 0) return `Every job posting on ${c.name}'s career board, checked daily.`;
  const payPct = s.pct_open_with_pay === null ? null : Math.round(Number(s.pct_open_with_pay));
  return join([
    `${plural(s.open_jobs, "open posting")} at ${c.name}.`,
    s.median_open_age_days !== null && `Median open ${plural(Math.round(s.median_open_age_days), "day")}.`,
    payPct !== null && `${payPct}% list pay${s.median_usd_annual_pay_midpoint !== null ? ` (median ${fmtMoney(s.median_usd_annual_pay_midpoint)}/yr)` : ""}.`,
    "Checked daily from the company's public job board.",
  ]);
}

// The card: public/og-card.png, built by brand/make_og.py. Bump the version
// whenever the image changes (apps cache link previews by image URL).
const OG_CARD_VERSION = 1;
const OG_CARD = {
  url: `/og-card.png?v=${OG_CARD_VERSION}`,
  width: 1200,
  height: 630,
  alt: "ReqCheck: see any job posting’s history: how long it’s been open, reposts, pay and every change.",
};

// openGraph + twitter blocks for a page. A page that sets openGraph replaces
// the layout's whole block (shallow merge), so every page calls this and the
// image is part of it.
export function shareMeta(title: string, description: string, path: string): Pick<Metadata, "openGraph" | "twitter"> {
  return {
    openGraph: { title, description, url: path, siteName: "ReqCheck", type: "website", locale: "en_US", images: [OG_CARD] },
    twitter: { card: "summary_large_image", title, description, images: [OG_CARD] },
  };
}
