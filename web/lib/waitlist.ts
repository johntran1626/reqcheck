// Pricing tiers (shown on /pricing) and waitlist form validation. Pure module:
// no server-only imports, so `npm test` can load it.
//
// Prices are PLANNED (founding prices, decided 2026-11-29), nothing is for sale
// yet. Founding offer (FOUNDING_OFFER): waitlist members get the first 2 months
// free and keep the founding price for their first year; honor it in billing. The waitlist measures who wants
// which tier at these prices. Stored in public.waitlist_signups via
// web.join_waitlist(): plan -> plan, role -> job_title (the "I am a" choice),
// use_case -> use_case, source -> "pricing".

export type PlanId = "pro" | "team";

export type Plan = {
  id: PlanId | "free";
  name: string;
  price: string;        // shown big
  per: string;          // shown after the price
  annual: string | null;
  forWho: string;
  features: string[];
};

export const PLANS: Plan[] = [
  {
    id: "free",
    name: "Free",
    price: "$0",
    per: "",
    annual: null,
    forWho: "Job seekers and anyone looking something up",
    features: [
      "Every company and job page, with full change history",
      "Check any posting link from Greenhouse, Lever or Ashby",
      "Job search across every company we track",
      "State of Hiring numbers, updated daily",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    price: "$49",
    per: "/month",
    annual: "or $490/year (save 17%)",
    forWho: "One tech recruiter or investor",
    features: [
      "5 saved searches across every company we track",
      "Daily alerts by email or Slack when a posting matches your search, such as a new role, one open 90+ days, a repost, a pay range change or changed requirements",
      "Ready-made lists of long-open and reposted roles, pay changes and new teams",
      "CSV export of any search",
      "Add up to 10 companies you care about to daily tracking",
    ],
  },
  {
    id: "team",
    name: "Team",
    price: "$149",
    per: "/month",
    annual: "or $1,490/year (save 17%)",
    forWho: "Tech recruiting agencies and VC firms",
    features: [
      "Everything in Pro, for 5 seats",
      "Unlimited saved searches and alerts",
      "API and webhooks with a feed of every new, changed and closed posting",
      "Full change history export every month",
      "Add up to 100 companies to daily tracking",
    ],
  },
];

export const FOUNDING_OFFER = {
  title: "Founding member offer",
  text: "Everyone who joins the waitlist before paid plans launch gets the first 2 months free, then keeps the founding price for their first year, even if prices go up for new customers.",
};

export const PLAN_CHOICES: { id: PlanId; label: string }[] = [
  { id: "pro", label: "Pro, $49/month" },
  { id: "team", label: "Team, $149/month" },
];

export const ROLE_CHOICES = [
  { id: "agency_recruiter", label: "Recruiter at an agency" },
  { id: "inhouse_recruiter", label: "In-house recruiter / talent team" },
  { id: "sales", label: "Sales / business development" },
  { id: "investor", label: "Investor / VC" },
  { id: "hr_comp", label: "HR / compensation" },
  { id: "data_research", label: "Data / research / journalism" },
  { id: "job_seeker", label: "Job seeker" },
  { id: "other", label: "Other" },
] as const;

export type WaitlistInput = {
  email: string;
  name: string | null;
  company: string | null;
  role: string;
  plan: string;
  useCase: string | null;
};

export type ParseResult = { ok: true; value: WaitlistInput } | { ok: false; error: string };

// Same rule as the check constraint on waitlist_signups.email.
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function text(form: FormData, key: string, max: number): string | null {
  const v = String(form.get(key) ?? "").replace(/\s+/g, " ").trim();
  return v ? v.slice(0, max) : null;
}

export function parseWaitlist(form: FormData): ParseResult {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    return { ok: false, error: "Please enter a valid email address." };
  }
  const plan = String(form.get("plan") ?? "");
  if (!PLAN_CHOICES.some((p) => p.id === plan)) return { ok: false, error: "Please pick a plan." };
  const role = String(form.get("role") ?? "");
  if (!ROLE_CHOICES.some((r) => r.id === role)) return { ok: false, error: "Please tell us what you do." };
  // use_case keeps line breaks; only trimmed and capped.
  const useCase = String(form.get("use_case") ?? "").trim().slice(0, 2000) || null;
  return {
    ok: true,
    value: { email, name: text(form, "name", 200), company: text(form, "company", 200), role, plan, useCase },
  };
}
