// The home page's history card: three real open postings with 4 (else 3)
// distinct changes after going live (title-level changes left out), a new set every Monday (UTC). Rule-based pick (web.demo_job_ids
// shuffles candidates per week); no AI, nothing invented. Only companies with a
// logo are shown.
import "server-only";
import { getDemoJobIds, getJob, type Job } from "./db";
import { isEdit, jobEvents, shortHistory, type HistoryEvent } from "./history";
import { logoSrc } from "./logos";
import { coreTitle, shortWhere } from "./format";
import { ATS_NAME } from "./site";

const DAY = 86_400_000;
const BATCH = 14; // postings with a logo looked at per week to find three good ones
const MIN_CHANGES = [4, 3]; // distinct changes an example needs: 4 preferred, then 3
const CANDIDATES = 30; // ids asked for (the function's maximum); some have no logo

// Weeks start on Monday 00:00 UTC (1970-01-01 was a Thursday).
export const weekNumber = (now = Date.now()) => Math.floor((now / DAY + 3) / 7);
export const weekStart = (week: number) => new Date((week * 7 - 3) * DAY).toISOString();

export type Pick = {
  jobId: string;
  title: string;
  company: string;
  slug: string;
  logo: string | null;
  where: string | null;
  ats: string | null;
  events: HistoryEvent[];
};

// Distinct changes that say something (a bare description edit does not count).
const telling = (events: HistoryEvent[]) =>
  new Set(events.filter((e) => (isEdit(e.kind) || e.kind === "up" || e.kind === "down" || e.kind === "padd") && e.fact !== "description_edited").map((e) => e.title)).size
  + (events.some((e) => e.kind === "repost") ? 1 : 0);

export async function getHomePicks(now = Date.now()): Promise<{ week: string; picks: Pick[] } | null> {
  try {
    const week = weekNumber(now);
    const ids = await getDemoJobIds(week, CANDIDATES);
    const jobs: (Job | null)[] = [];
    // 3 at a time: web_reader allows 20 connections
    for (let i = 0; i < ids.length && jobs.length < BATCH; i += 3) {
      const got = await Promise.all(ids.slice(i, i + 3).map((id) => getJob(id)));
      jobs.push(...got.filter((j) => j && logoSrc(j.company.slug)));
    }
    const picked: { j: Job; events: HistoryEvent[] }[] = [];
    for (const min of MIN_CHANGES) {
      for (const j of jobs) {
        if (picked.length === 3) break;
        if (!j || !j.is_open || picked.some((p) => p.j.company.slug === j.company.slug)) continue;
        // Title-level changes sit too close to "Title changed": left out of the examples.
        const events = jobEvents(j)
          .filter((e) => !e.fact?.startsWith("seniority_"))
          // "Posted" says "first seen by ReqCheck ..." on the job page; the card names the board instead.
          // Title changes: show the role names, not the pay/location text tacked on after them.
          .map((e) => {
            if (e.kind !== "title" || !e.before || !e.after) return e;
            const [a, b] = [coreTitle(e.before, j.company.name), coreTitle(e.after, j.company.name)];
            return a === b ? e : { ...e, detail: `${a} → ${b}` };
          })
          .map((e) => (e.kind === "post" && e.title === "Posted"
            ? { ...e, detail: `First published on ${ATS_NAME[j.company.ats_provider ?? ""] ?? "the company's job board"}` } : e));
        if (telling(events) >= min) picked.push({ j, events });
      }
    }
    if (picked.length === 0) return null;
    return {
      week: weekStart(week),
      picks: picked.map(({ j, events }) => ({
        jobId: String(j.job_id), title: coreTitle(j.title, j.company.name), company: j.company.name, slug: j.company.slug, logo: logoSrc(j.company.slug),
        where: shortWhere(j.location), ats: j.company.ats_provider ?? null, events: shortHistory(events, 4),
      })),
    };
  } catch {
    return null; // the hero shows without the card
  }
}
