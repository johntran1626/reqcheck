// POST /check/ask {job_id, q, token} -> {answer} | {error}. Lives under /check
// so the existing Cloudflare rate-limit rule on that path covers it. Read-only:
// one DB lookup + one small model call, Turnstile-gated.
import { getJob } from "@/lib/db";
import { askAboutJob, MAX_QUESTION } from "@/lib/ask";
import { verifyTurnstile } from "@/lib/turnstile";

const json = (body: object, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  let b: { job_id?: unknown; q?: unknown; token?: unknown };
  try { b = await req.json(); } catch { return json({ error: "Bad request." }, 400); }
  const q = typeof b.q === "string" ? b.q.trim() : "";
  if (!q || q.length > MAX_QUESTION) return json({ error: `Questions can be up to ${MAX_QUESTION} characters.` }, 400);
  if (!(await verifyTurnstile(typeof b.token === "string" ? b.token : "", req.headers.get("cf-connecting-ip")))) {
    return json({ error: "The bot check didn't pass. Please try again." }, 403);
  }
  const j = await getJob(String(b.job_id ?? ""));
  if (!j) return json({ error: "Posting not found." }, 404);
  const answer = await askAboutJob(j, q);
  if (!answer) return json({ error: "Can't answer right now. Please try again later." }, 503);
  return json({ answer });
}
