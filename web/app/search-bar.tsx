"use client";
// The one search bar: takes a job link OR a company name. A plain GET form to
// /check (works without JavaScript; /check handles both). With JavaScript,
// typing a name shows matching companies with quick-look numbers, filtered in
// the browser from /company-index.json (loaded once, edge-cached).
import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PROVIDER_LABELS, parseJobLink } from "@/lib/check-url";
import { CoMark } from "./co-mark";
import { looksLikeLink, matchCompanies, type CompanyIndexEntry } from "@/lib/company-match";

let indexPromise: Promise<CompanyIndexEntry[]> | null = null;
export function loadIndex(): Promise<CompanyIndexEntry[]> {
  indexPromise ??= fetch("/company-index.json")
    .then((r) => (r.ok ? r.json() : []))
    .catch(() => {
      indexPromise = null; // try again on the next focus
      return [];
    });
  return indexPromise;
}

const pct = (n: number | null) => (n === null ? null : `${Math.round(n)}%`);
const money = (n: number | null | undefined) =>
  n === null || n === undefined ? null : `$${Math.round(n / 1000)}K`;

export function SearchBar({ size = "hero", defaultValue = "", autoFocus = false }: {
  size?: "hero" | "mini";
  defaultValue?: string;
  autoFocus?: boolean;
}) {
  const router = useRouter();
  const id = useId();
  const [q, setQ] = useState(defaultValue);
  const [index, setIndex] = useState<CompanyIndexEntry[] | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLFormElement>(null);
  // The long hero placeholder is cut off on phones; swap after hydration.
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    if (size !== "hero") return;
    const mq = window.matchMedia("(max-width: 640px)");
    const update = () => setNarrow(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [size]);

  const text = q.trim();
  const isLink = looksLikeLink(text);
  const parsed = isLink ? parseJobLink(text) : null;
  const matches = !isLink && text && index ? matchCompanies(index, text, 6) : [];

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const ensureIndex = () => {
    if (!index) loadIndex().then(setIndex);
  };

  let hint: React.ReactNode = null;
  if (parsed?.kind === "blocked") {
    hint = <>{parsed.site} links can&apos;t be checked. Open the posting, click Apply, and paste the link you land on.</>;
  } else if (parsed?.kind === "posting" || parsed?.kind === "board") {
    hint = <>Job link from a {PROVIDER_LABELS[parsed.provider]} board. Press <b>Enter</b> to see the posting&apos;s history.</>;
  } else if (!isLink && text && index && matches.length === 0) {
    hint = <>No tracked company matches “{text}”. Paste a job link instead, or press <b>Enter</b> to search.</>;
  }
  const showPanel = open && (matches.length > 0 || hint !== null);
  const listId = `${id}-list`;

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showPanel || matches.length === 0) {
      if (e.key === "Escape") setOpen(false);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => (a + 1) % matches.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (a <= 0 ? matches.length - 1 : a - 1));
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      router.push(`/companies/${matches[active].slug}`);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <form ref={boxRef} className={`sbar sbar-${size}`} action="/check" method="get" role="search">
      <label htmlFor={`${id}-q`} className="sr-only">Job link or company name</label>
      <div className="sbar-field">
        {size === "hero" && (
          <svg className="sbar-icon" width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
            <path d="M15.5 15.5L20 20" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        )}
        <input
          id={`${id}-q`} name="url" type="text" autoComplete="off" spellCheck={false} required maxLength={2000}
          autoFocus={autoFocus}
          placeholder={size === "hero" && !narrow ? "Paste a job link or type a company…" : "Job link or company"}
          value={q}
          role="combobox" aria-autocomplete="list" aria-expanded={showPanel && matches.length > 0}
          aria-controls={listId}
          aria-activedescendant={active >= 0 && matches[active] ? `${id}-o${active}` : undefined}
          onFocus={() => { ensureIndex(); setOpen(true); }}
          onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(-1); ensureIndex(); }}
          onKeyDown={onKeyDown}
        />
        <button type="submit" aria-label="Check"><svg width={size === "hero" ? 32 : 20} height={size === "hero" ? 32 : 20} viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.6" />
            <path d="M15.5 15.5L20 20" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          </svg></button>
      </div>
      {showPanel && (
        <div className="sbar-panel" aria-live="polite">
          {matches.length > 0 && (
            <>
              <p className="sbar-head">Companies · quick look</p>
              <ul id={listId} role="listbox" aria-label="Matching companies">
                {matches.map((c, i) => {
                  const paid = pct(c.pct_open_with_pay);
                  const med = money(c.median_usd_annual_pay_midpoint);
                  return (
                    <li key={c.slug} id={`${id}-o${i}`} role="option" aria-selected={i === active}>
                      <a href={`/companies/${c.slug}`} className="sbar-opt" onMouseEnter={() => setActive(i)}>
                        <CoMark name={c.name} src={c.logo} />
                        <span className="sbar-name">{c.name}</span>
                        {size === "hero" && (
                          <span className="sbar-chips">
                            <span>{c.open_jobs.toLocaleString("en-US")} open</span>
                            {paid && <span>{paid} list pay</span>}
                            {med && <span>median {med}</span>}
                            {c.median_open_age_days !== null && <span>{Math.round(c.median_open_age_days)} days median open</span>}
                          </span>
                        )}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {hint && <p className="sbar-hint">{hint}</p>}
        </div>
      )}
    </form>
  );
}
