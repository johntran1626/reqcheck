"use client";
// Home hero card: one real posting's dated history (lib/home-picks.ts). The
// examples take turns on their own: the active dot fills up, and when it is
// full the next example shows. Hover or keyboard focus pauses it; dots pick one.
// All examples sit stacked in one grid cell, so the card keeps the height of
// the tallest and never jumps. Reduced motion: no auto-advance, no animation.
import { useState } from "react";
import Link from "next/link";
import type { Pick } from "@/lib/home-picks";
import { ATS_NAME } from "@/lib/site";
import { fmtShortDate } from "@/lib/format";
import { Marker } from "../ui/marker";
import { CoMark } from "../co-mark";

export function HistoryCard({ week, picks }: { week: string; picks: Pick[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = picks.length;

  return (
    <div className={`hc${paused ? " paused" : ""}`}
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setPaused(false); }}>
      <div className="hc-top">
        <span className="eyebrow">This week&apos;s examples <span className="eyebrow-dim">· week of {fmtShortDate(week)}</span></span>
      </div>
      <div className="hc-stack">
        {picks.map((p, k) => (
          <article key={p.jobId} className={`hc-card${k === i ? " on" : ""}`} aria-hidden={k !== i} inert={k !== i}>
            <div className="hc-head">
              <div className="hc-who">
                <CoMark name={p.company} src={p.logo} className="co-logo" />
                <div className="hc-names">
                  <Link href={`/jobs/${p.jobId}`} prefetch={false} className="hc-title">{p.title}</Link>
                  <div className="hc-sub">{[p.company, p.where].filter(Boolean).join(" · ")}</div>
                </div>
              </div>
            </div>
            <ol className="ev-list">
              {p.events.map((e, j) => (
                <li key={j} className="ev-row" style={{ ["--j" as string]: j }}>
                  <Marker kind={e.kind} size={22} />
                  <div className="ev-text"><span className="ev-title">{e.title}</span>{e.detail && <span className="ev-detail">{e.detail}</span>}</div>
                  <time className="ev-date" dateTime={e.date}>{fmtShortDate(e.date)}</time>
                </li>
              ))}
            </ol>
            <div className="hc-foot">
              <span>
                Source:{" "}
                {p.ats && ATS_NAME[p.ats] ? (
                  // eslint-disable-next-line @next/next/no-img-element -- tiny static file
                  <><img className="inline-logo" src={`/ats/${p.ats}.png`} alt="" width={16} height={16} />{ATS_NAME[p.ats]}</>
                ) : <>the company&apos;s job board</>}
              </span>
              <Link href={`/jobs/${p.jobId}`} prefetch={false} className="link-strong">See full history →</Link>
            </div>
          </article>
        ))}
      </div>
      {n > 1 && (
        <div className="dots">
          {picks.map((x, k) => (
            <button key={x.jobId} type="button" aria-label={`Show ${x.title} at ${x.company}`} aria-pressed={k === i}
              className={k === i ? "dot on" : "dot"} onClick={() => setI(k)}>
              {/* Fills over the example's time; when it ends, the next one shows. */}
              {k === i && <span key={i} className="dot-fill" onAnimationEnd={() => setI((i + 1) % n)} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
