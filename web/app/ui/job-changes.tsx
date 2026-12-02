// Change chips for one job-list row: the 3 facts a job seeker wants first, the
// rest behind "+N more" (a hover/focus popover, no script).
import type { ReactNode } from "react";
import { changeLabel, fmtDate, fmtInt } from "@/lib/format";
import { factKind, type EventKind } from "@/lib/history";
import type { ListChanges, SearchRow } from "@/lib/db";
import { Tag } from "./marker";

const MAX_CHIPS = 3;

const PAY_CHIP: Record<string, [EventKind, string]> = {
  pay_lowered: ["down", "Pay down"], pay_raised: ["up", "Pay up"], pay_added: ["padd", "Pay added"],
  pay_removed: ["down", "Pay removed"], pay_changed: ["pay", "Pay adjusted"],
};

// Order = what matters most when scanning a list. Pay facts and plain
// description edits are never repeated in the "more" list.
export function rowTags(j: SearchRow, ch: ListChanges | undefined, editedFilter: boolean): ReactNode[] {
  const chips: { key: string; kind: EventKind; text: string }[] = [];
  if (!j.is_open) chips.push({ key: "close", kind: "close", text: `Closed ${fmtDate(j.closed_at)}` });
  const pay = ch?.pay_dir ? PAY_CHIP[ch.pay_dir] : undefined;
  if (pay) {
    // The percent is shown only when it agrees with the fact (down = negative).
    const pct = ch ? payPct(j, ch) : null;
    const ok = pct !== null && (pay[0] === "down" ? pct < 0 : pay[0] === "up" ? pct > 0 : false);
    chips.push({ key: "pay", kind: pay[0], text: ok ? `${pay[1]} ${Math.abs(pct)}%` : pay[1] });
  }
  if (j.prior_closed_postings > 0) {
    chips.push({ key: "repost", kind: "repost", text: j.prior_closed_postings === 1 ? "Reposted" : `Posted ${fmtInt(j.prior_closed_postings + 1)} times` });
  }
  if (ch && ch.edits > 0) chips.push({ key: "edit", kind: "edit", text: `Edited ${fmtInt(ch.edits)} ${ch.edits === 1 ? "time" : "times"}` });
  else if (editedFilter) chips.push({ key: "edit", kind: "edit", text: "Edited after posting" });

  // Lowest priority: goes behind "+N more" once 3 other chips already show.
  const age = j.posting_age_days === null ? null : Math.floor(j.posting_age_days);
  if (j.is_open && age !== null && age < 7) chips.push({ key: "new", kind: "post", text: "New this week" });

  const shown = chips.slice(0, MAX_CHIPS);
  const more: { key: string; kind: EventKind; text: string }[] = chips.slice(MAX_CHIPS);
  const seen = new Set<EventKind>();
  for (const f of ch?.facts ?? []) {
    if (f.startsWith("pay_") || f === "description_edited") continue;
    const kind = factKind(f);
    if (seen.has(kind)) continue; // title + level words: one line
    seen.add(kind);
    more.push({ key: f, kind, text: changeLabel(f) });
  }

  const out: ReactNode[] = shown.map((c) => <Tag key={c.key} kind={c.kind}>{c.text}</Tag>);
  if (more.length) {
    out.push(
      <span key="more" className="jmorechips">
        <button type="button" className="jmorechips-btn" aria-label={`${more.length} more changes`}>+{more.length} more</button>
        <ul className="jmorechips-pop">
          {more.map((c) => <li key={c.key}><Tag kind={c.kind}>{c.text}</Tag></li>)}
        </ul>
      </span>,
    );
  }
  return out;
}

// How far listed pay moved since the first pay change, as a whole percent of the
// midpoint of the range. Only for yearly amounts in one currency; else null.
function payPct(j: SearchRow, ch: ListChanges): number | null {
  const from = ch.pay_from;
  if (!from || (from.period && from.period !== "year")) return null;
  if ((from.currency ?? "USD") !== (j.pay_currency ?? "USD")) return null;
  const mid = (a: number | null, b: number | null) => (a !== null && b !== null ? (a + b) / 2 : (a ?? b));
  const was = mid(from.min, from.max), now = mid(j.pay_min_annual, j.pay_max_annual);
  if (!was || !now) return null;
  const pct = Math.round(((now - was) / was) * 100);
  return pct === 0 ? null : pct;
}
