import { getLastBoardCheck } from "@/lib/db";

// Health check for an uptime monitor (UptimeRobot): 200 while the daily scrape
// is working, 503 when no company board was checked successfully in the last
// STALE_HOURS (scrape not running: GitHub cron/Actions, Cloudflare timer, or the
// scraper itself broke) or when the database can't be reached.
// worker.ts edge-caches the 200 for up to an hour (never a 503), so an alert can
// come up to ~1 h after the threshold. Fine for a daily job.
const STALE_HOURS = 36;

export async function GET() {
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
  let last: string | null;
  try {
    last = await getLastBoardCheck();
  } catch {
    return Response.json({ status: "db_error" }, { status: 503, headers });
  }
  const hours = last === null ? null : Math.round(((Date.now() - Date.parse(last)) / 3_600_000) * 10) / 10;
  const ok = hours !== null && hours < STALE_HOURS;
  return Response.json(
    { status: ok ? "ok" : "stale", last_board_check: last, hours_since: hours, stale_after_hours: STALE_HOURS },
    { status: ok ? 200 : 503, headers },
  );
}
