// A posting's history told as a chat thread (design A2): date dividers, one
// bubble per change with its from → to line. Oldest first, like a chat.
// Facts only: every bubble is something the job board showed on that date.
import type { ReactNode } from "react";
import type { Job, JobVersion } from "@/lib/db";
import { changeBubbles, fieldChangeLabel, fmtDate } from "@/lib/format";
import { Mark } from "./logo";

const DAY = 86_400_000;

export function Divider({ children }: { children: ReactNode }) {
  return <p className="chat-date">{children}</p>;
}

// One speaker turn: the mark as avatar, then one or more bubbles.
export function Turn({ children }: { children: ReactNode }) {
  return (
    <div className="chat-turn">
      <span className="chat-avatar" aria-hidden="true"><Mark size={24} /></span>
      <div className="chat-bubbles">{children}</div>
    </div>
  );
}

// The reader's side (right, yellow). Used by the home-page demo.
export function Ask({ children }: { children: ReactNode }) {
  return <div className="chat-ask"><p className="bubble bubble-me">{children}</p></div>;
}

// compact = home-page demo: no "first seen" turn, at most `maxChanges` change bubbles.
export function JobThread({ j, intro, after, compact = false, maxChanges }: {
  j: Job; intro?: ReactNode[]; after?: ReactNode; compact?: boolean; maxChanges?: number;
}) {
  const v1 = j.history.find((v) => v.version === 1);
  const later = j.history.filter((v) => v.version > 1).sort((a, b) => a.version - b.version);
  // The board's own publish date, when it is clearly earlier than our first look.
  const postedEarlier = j.posted_at && v1 && Date.parse(v1.captured_at) - Date.parse(j.posted_at) > DAY;

  return (
    <div className="chat">
      {intro && intro.length > 0 && (
        <Turn>{intro.map((line, i) => <p key={i} className="bubble">{line}</p>)}</Turn>
      )}
      {postedEarlier && (
        <>
          <Divider>{fmtDate(j.posted_at)} · publish date on the board</Divider>
          <Turn><p className="bubble">{j.company.name} posted <b>{j.title}</b>.</p></Turn>
        </>
      )}
      {later.map((v) => <VersionTurn key={v.version} v={v} max={maxChanges} hideVersion={compact} />)}
      {!j.is_open && j.closed_at && (
        <>
          <Divider>{fmtDate(j.closed_at)} · closed</Divider>
          <Turn><p className="bubble">Taken off {j.company.name}&apos;s job board.</p></Turn>
        </>
      )}
      {after}
    </div>
  );
}

function VersionTurn({ v, max, hideVersion }: { v: JobVersion; max?: number; hideVersion?: boolean }) {
  // Change facts come from the daily refresh; until it has run for this
  // version, or when no tracked fact changed, show the fields that differ.
  const facts = v.facts ?? [];
  const bubbles = facts.length > 0
    ? changeBubbles(facts, v.fact_details ?? {})
    : (v.changed ?? []).map((f) => ({ label: fieldChangeLabel(f), detail: null, tone: null }));
  if (max !== undefined && bubbles.length > max) {
    // keep the most telling ones: bubbles with a tone (pay up, more years, ...) first
    bubbles.sort((a, b) => Number(!!b.tone) - Number(!!a.tone));
    bubbles.length = max;
  }
  return (
    <>
      <Divider>{fmtDate(v.captured_at)}{!hideVersion && <> · version {v.version}</>}</Divider>
      <Turn>
        {bubbles.length === 0 ? (
          <p className="bubble">Only formatting changed.</p>
        ) : bubbles.map((b) => (
          <div key={b.label} className="bubble bubble-change">
            <span className={`tag${b.tone ? ` tag-${b.tone}` : ""}`}>{b.label}</span>
            {b.detail && <span className="change-detail">{b.detail}</span>}
          </div>
        ))}
      </Turn>
    </>
  );
}
