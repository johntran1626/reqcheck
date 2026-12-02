"use client";
// "One record of every posting, read three ways": tabs by reader. Unbuilt
// features say "Planned" (never shown as live).
import { useRef, useState } from "react";
import Link from "next/link";

type Card = { title: string; body: string; href: string; cta: string; planned?: boolean };
const TABS: { id: string; label: string; cards: Card[] }[] = [
  { id: "recruiters", label: "For recruiters", cards: [
    { title: "Roles that are stuck", body: "See which postings have been open 90+ days or were reposted, so you know where a company needs help.", href: "/jobs?old=1", cta: "See roles open 90+ days" },
    { title: "Postings that changed", body: "Pay, title or requirements edited after going live, dated, with the before and after.", href: "/jobs?changed=1", cta: "See edited postings" },
    { title: "Alerts on your accounts", body: "Follow the companies you work with and hear when their roles change.", href: "/account/alerts", cta: "Set up alerts" },
  ] },
  { id: "investors", label: "For investors", cards: [
    { title: "Hiring pace by company", body: "Openings added and closed week by week, on every company's page.", href: "/companies", cta: "Browse companies" },
    { title: "Where the team grows", body: "Which departments are hiring now, and how many roles each has open.", href: "/companies", cta: "Browse companies" },
    { title: "Export the record", body: "Download any search or company page as a CSV, with each posting's changes.", href: "/pricing", cta: "See plans" },
  ] },
  { id: "seekers", label: "For job seekers", cards: [
    { title: "How long it has been open", body: "Every posting shows when it first appeared and every time it changed.", href: "/jobs", cta: "Browse jobs" },
    { title: "What changed", body: "Title, pay or requirements edited? See the before and after.", href: "/jobs?changed=1", cta: "See edited postings" },
    { title: "Look up a job link", body: "Paste a Greenhouse, Lever or Ashby link to see its history.", href: "/check", cta: "Look up a posting" },
  ] },
];

export function Features() {
  const [tab, setTab] = useState(0);
  const btns = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (to: number) => { const t = (to + TABS.length) % TABS.length; setTab(t); btns.current[t]?.focus(); };
  const cur = TABS[tab];
  return (
    <>
      <div role="tablist" aria-label="Who it is for" className="tabs">
        {TABS.map((t, k) => (
          <button key={t.id} ref={(el) => { btns.current[k] = el; }} role="tab" type="button" id={`tab-${t.id}`}
            aria-selected={k === tab} aria-controls="feature-panel" tabIndex={k === tab ? 0 : -1}
            className={k === tab ? "tab on" : "tab"} onClick={() => setTab(k)}
            onKeyDown={(e) => { if (e.key === "ArrowRight") move(tab + 1); if (e.key === "ArrowLeft") move(tab - 1); }}>
            {t.label}
          </button>
        ))}
      </div>
      <div id="feature-panel" role="tabpanel" aria-labelledby={`tab-${cur.id}`} className="feature-grid">
        {cur.cards.map((c) => (
          <Link key={c.title} href={c.href} prefetch={false} className="card feature-card">
            <span className="feature-title">{c.title}{c.planned && <span className="planned">Planned</span>}</span>
            <span className="feature-body">{c.body}</span>
            <span className="feature-cta">{c.cta} →</span>
          </Link>
        ))}
      </div>
    </>
  );
}
