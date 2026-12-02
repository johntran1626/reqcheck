// Small pieces shared by the company, job and State of Hiring pages.
import Link from "next/link";
import type { ReactNode } from "react";
import { fmtInt, fmtPct } from "@/lib/format";
import { WORK_KEYS, WORK_LABELS } from "@/lib/search";

// One <dt>/<dd> pair for .stat-cards (lead = yellow card) or .fact-card (wide = full row).
export function Stat({ label, value, lead = false, wide = false }: {
  label: string; value: string; lead?: boolean; wide?: boolean;
}) {
  return (
    <div className={lead ? "lead" : wide ? "wide" : undefined}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

// One .hbars row: label, a bar `pct` wide (no bar when null), value on the right.
export function HBar({ label, pct, value }: { label: ReactNode; pct: number | null; value: ReactNode }) {
  return (
    <div className="hbar">
      <span>{label}</span>
      <span className="hbar-track" aria-hidden="true">{pct !== null && <span style={{ width: `${pct}%` }} />}</span>
      <span className="num">{value}</span>
    </div>
  );
}

type WorkCounts = Partial<Record<string, number>> | null | undefined;

export const workTotal = (counts: WorkCounts) => WORK_KEYS.reduce((n, k) => n + (counts?.[k] ?? 0), 0);

// "Remote, hybrid or onsite" card: stacked bar + legend. `link` makes legend labels links.
export function WorkModelCard({ counts, link, note }: {
  counts: WorkCounts;
  link?: (key: string) => string;
  note?: (total: number) => ReactNode;
}) {
  const total = workTotal(counts);
  if (!counts || total === 0) return null;
  const keys = WORK_KEYS.filter((k) => (counts[k] ?? 0) > 0);
  const share = (k: string) => (100 * (counts[k] ?? 0)) / total;
  return (
    <section className="outline-card">
      <h2>Remote, hybrid or onsite</h2>
      <div className="stack-bar" aria-hidden="true">
        {keys.map((k) => <span key={k} className={`stack-${k}`} style={{ width: `${share(k)}%` }} />)}
      </div>
      <ul className="stack-legend">
        {keys.map((k) => (
          <li key={k}>
            <span className={`stack-dot stack-${k}`} aria-hidden="true" />
            {link && k !== "unknown" ? <Link href={link(k)} prefetch={false}>{WORK_LABELS[k]}</Link> : WORK_LABELS[k]}{" "}
            <b>{fmtPct(share(k))}</b> <span className="muted">({fmtInt(counts[k])})</span>
          </li>
        ))}
      </ul>
      {note && <p className="fine">{note(total)}</p>}
    </section>
  );
}
