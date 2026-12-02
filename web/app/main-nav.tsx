"use client";
// Header menus: Product and Data open on hover or click (plain list), Pricing
// is a plain link. On phones one "Menu" button opens every link in a panel.
// The HTML is the same for everyone (edge-cached pages); nothing here reads the session.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { BILLING_ENABLED } from "@/lib/billing-config";

type Item = { title: string; href: string; plan?: "Pro" | "Team" };
type Group = { head?: string; items: Item[] };
const MENUS: { id: "product" | "data"; label: string; groups: Group[] }[] = [
  { id: "product", label: "Product", groups: [
    { head: "Track", items: [
      { title: "Check a job link", href: "/check" },
      { title: "Email alerts", href: "/account/alerts" },
      ...(BILLING_ENABLED ? [{ title: "Saved searches", href: "/account/searches", plan: "Pro" as const }] : []),
      ...(BILLING_ENABLED ? [{ title: "CSV builder", href: "/account/export", plan: "Pro" as const }] : []),
    ] },
    ...(BILLING_ENABLED ? [{ head: "Connect", items: [
      { title: "API", href: "/account/api", plan: "Team" as const },
      { title: "Webhooks", href: "/account/webhooks", plan: "Team" as const },
    ] }] : []),
  ] },
  { id: "data", label: "Data", groups: [
    { items: [
      { title: "Browse jobs", href: "/jobs" },
      { title: "Companies", href: "/companies" },
      { title: "State of Hiring", href: "/state-of-hiring" },
      { title: "Ready-made lists", href: "/lists" },
    ] },
  ] },
];

const DATA_PATHS = /^\/(jobs|companies|state-of-hiring|lists|data)(\/|$)/;
const PRODUCT_PATHS = /^\/(check|account\/(alerts|api|webhooks|searches|export)|docs)(\/|$)/;

function Chevron() {
  return <svg className="chev" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>;
}

export function MainNav() {
  const path = usePathname();
  const [open, setOpen] = useState<string | null>(null);
  const [phone, setPhone] = useState(false);
  const [lastPath, setLastPath] = useState(path);
  const box = useRef<HTMLDivElement>(null);
  if (path !== lastPath) { setLastPath(path); setOpen(null); setPhone(false); }

  useEffect(() => {
    if (!open && !phone) return;
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) { setOpen(null); setPhone(false); } };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(null); setPhone(false); } };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open, phone]);

  const active = DATA_PATHS.test(path) ? "data" : PRODUCT_PATHS.test(path) ? "product" : path.startsWith("/pricing") ? "pricing" : null;

  return (
    <div className="main-nav" ref={box} onMouseLeave={() => setOpen(null)}>
      <nav aria-label="Main" className="nav-wide">
        {MENUS.map((m) => {
          const isOpen = open === m.id;
          return (
            <div key={m.id} className="nav-menu">
              <button type="button" className={`navbtn${isOpen || active === m.id ? " on" : ""}`} aria-expanded={isOpen}
                aria-controls={`menu-${m.id}`} onClick={() => setOpen(isOpen ? null : m.id)} onMouseEnter={() => setOpen(m.id)}>
                {m.label}<Chevron />
              </button>
              {isOpen && (
                <div id={`menu-${m.id}`} className="menu-panel">
                  {m.groups.map((g, gi) => (
                    <div key={gi} className="menu-group">
                      {g.head && <p className="menu-head">{g.head}</p>}
                      {g.items.map((it) => (
                        <Link key={it.title} href={it.href} className="menuitem" onClick={() => setOpen(null)}>
                          {it.title}{it.plan && <span className="planned">{it.plan}</span>}
                        </Link>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        <Link href="/pricing" className={`navbtn${active === "pricing" ? " on" : ""}`} onMouseEnter={() => setOpen(null)}>Pricing</Link>
      </nav>

      <button type="button" className="navbtn nav-phone-btn" aria-expanded={phone} aria-controls="menu-phone" onClick={() => setPhone((p) => !p)}>
        Menu<Chevron />
      </button>
      {phone && (
        <nav id="menu-phone" aria-label="Main" className="menu-panel menu-phone">
          {MENUS.map((m) => (
            <div key={m.id} className="menu-group">
              <p className="menu-head">{m.label}</p>
              {m.groups.flatMap((g) => g.items).map((it) => (
                <Link key={it.title} href={it.href} className="menuitem" onClick={() => setPhone(false)}>
                  {it.title}{it.plan && <span className="planned">{it.plan}</span>}
                </Link>
              ))}
            </div>
          ))}
          <Link href="/pricing" className="menuitem" onClick={() => setPhone(false)}>Pricing</Link>
        </nav>
      )}
    </div>
  );
}
