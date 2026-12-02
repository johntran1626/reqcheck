// "Check a job posting": turn a pasted link into (provider, board token, job id).
// Parse only: the pasted URL is never fetched (no proxying, no SSRF).
// Pure functions, no imports: unit-tested with `npm test` (node --test).

export type Provider = "greenhouse" | "lever" | "ashby";

export type ParsedLink =
  | { kind: "posting"; provider: Provider; token: string | null; jobId: string }
  | { kind: "board"; provider: Provider; token: string } // a job board, not one posting
  | { kind: "blocked"; site: "LinkedIn" | "Indeed" }     // links we never accept
  | { kind: "unsupported" }                               // a link, but not a known job board
  | { kind: "invalid" }                                   // not a link
  | { kind: "empty" };

export const PROVIDERS: readonly Provider[] = ["greenhouse", "lever", "ashby"];
export const PROVIDER_LABELS: Record<Provider, string> = { greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby" };

// Same rule as companies.ats_board_token in schema.sql.
export const TOKEN_RE = /^[A-Za-z0-9._-]{1,200}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GH_ID_RE = /^\d{1,20}$/;

const GREENHOUSE_HOSTS = new Set([
  "boards.greenhouse.io", "job-boards.greenhouse.io",
  "boards.eu.greenhouse.io", "job-boards.eu.greenhouse.io",
]);
const LEVER_HOSTS = new Set(["jobs.lever.co", "jobs.eu.lever.co"]);
const ASHBY_HOSTS = new Set(["jobs.ashbyhq.com"]);

export const MAX_INPUT = 2000;

function decode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

// A board token from a path segment, or null if it can't be one we store.
const token = (seg: string | undefined) => {
  const t = seg === undefined ? "" : decode(seg).trim();
  return TOKEN_RE.test(t) ? t : null;
};

const isHost = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

export function parseJobLink(input: string | null | undefined): ParsedLink {
  let text = (input ?? "").trim().slice(0, MAX_INPUT);
  if (!text) return { kind: "empty" };
  // "check this https://..." -> the first link in the text
  const inText = text.match(/https?:\/\/\S+/i);
  if (inText) text = inText[0];
  else if (/\s/.test(text)) return { kind: "invalid" };
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = `https://${text}`;

  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return { kind: "invalid" };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { kind: "invalid" };
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host.includes(".")) return { kind: "invalid" };

  if (isHost(host, "linkedin.com") || host === "lnkd.in") return { kind: "blocked", site: "LinkedIn" };
  if (/(^|\.)indeed\.[a-z.]+$/.test(host)) return { kind: "blocked", site: "Indeed" };

  const segs = url.pathname.split("/").filter(Boolean);
  const q = url.searchParams;

  if (GREENHOUSE_HOSTS.has(host)) {
    // /embed/job_app?for=<token>&token=<id>
    if (segs[0] === "embed") {
      const t = token(q.get("for") ?? undefined);
      const id = q.get("token") ?? q.get("gh_jid") ?? "";
      if (GH_ID_RE.test(id)) return { kind: "posting", provider: "greenhouse", token: t, jobId: id };
      return t ? { kind: "board", provider: "greenhouse", token: t } : { kind: "unsupported" };
    }
    const t = token(segs[0]);
    // /<token>/jobs/<id>
    if (segs[1] === "jobs" && GH_ID_RE.test(segs[2] ?? "")) {
      return { kind: "posting", provider: "greenhouse", token: t, jobId: segs[2] };
    }
    const jid = q.get("gh_jid") ?? "";
    if (GH_ID_RE.test(jid)) return { kind: "posting", provider: "greenhouse", token: t, jobId: jid };
    return t ? { kind: "board", provider: "greenhouse", token: t } : { kind: "unsupported" };
  }

  if (LEVER_HOSTS.has(host) || ASHBY_HOSTS.has(host)) {
    const provider: Provider = LEVER_HOSTS.has(host) ? "lever" : "ashby";
    const t = token(segs[0]);
    // /<token>/<uuid>[/apply | /application]
    if (UUID_RE.test(segs[1] ?? "")) {
      return { kind: "posting", provider, token: t, jobId: segs[1].toLowerCase() };
    }
    const jid = provider === "ashby" ? q.get("ashby_jid") ?? "" : "";
    if (UUID_RE.test(jid)) return { kind: "posting", provider, token: t, jobId: jid.toLowerCase() };
    return t ? { kind: "board", provider, token: t } : { kind: "unsupported" };
  }

  // A company's own careers page with an embedded board: ?gh_jid= / ?ashby_jid=
  const gh = q.get("gh_jid") ?? "";
  if (GH_ID_RE.test(gh)) return { kind: "posting", provider: "greenhouse", token: null, jobId: gh };
  const ashby = q.get("ashby_jid") ?? "";
  if (UUID_RE.test(ashby)) return { kind: "posting", provider: "ashby", token: null, jobId: ashby.toLowerCase() };

  return { kind: "unsupported" };
}
