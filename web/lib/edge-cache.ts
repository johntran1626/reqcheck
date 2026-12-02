// Edge page cache with a last-good backup (used by worker.ts; tested in
// tests/edge-cache.test.ts). No Next or Cloudflare imports, so it runs in node.
//
// Normal day: a page is rendered at most once per EDGE_TTL per Cloudflare data
// center ("fresh" copy), exactly as before.
// Bad day (database overloaded, e.g. a big backfill): when a fresh render
//   - fails (5xx, a thrown error, or a 200 whose HTML holds a failed section:
//     Next marks those with `data-dgst=`), or
//   - takes longer than SLOW_MS,
// the visitor gets the last good copy of that page (kept BACKUP_TTL) instead of
// the "This page couldn't load" screen. A slow render keeps running in the
// background and refreshes both copies if it succeeds. While a page is being
// served stale, the stale copy is also put in the fresh slot for STALE_TTL, so
// a burst of visitors does not start a new database query each.
// A page that has never rendered successfully in this data center since the
// last deploy has no backup: then the visitor waits for the render, as before.
// Error pages are never stored.

export const EDGE_TTL = 3600; // fresh copy, seconds
export const BACKUP_TTL = 7 * 86400; // last good copy, seconds
export const STALE_TTL = 60; // fresh slot holds a stale copy this long
export const BROWSER_TTL = 300; // browser reuse of a good page
export const STALE_BROWSER_TTL = 60; // browser reuse of a stale page
export const SLOW_MS = 4000; // render slower than this → serve backup if any

export type PageCache = {
  match(key: Request): Promise<Response | undefined>;
  put(key: Request, res: Response): Promise<void>;
};

export type ServeOptions = {
  cache: PageCache;
  key: Request; // fresh slot
  backupKey: Request; // last good copy
  render: () => Promise<Response>;
  waitUntil: (p: Promise<unknown>) => void;
  slowMs?: number;
  // false: never keep or serve a backup (e.g. /status, whose 503 must reach
  // the uptime monitor). Errors then pass through as before.
  allowStale?: boolean;
};

type Rendered = {
  status: number;
  headers: Headers;
  body: ArrayBuffer | null;
  good: boolean; // safe to store
  broken: boolean; // an error the visitor should not see if a backup exists
};

const SLOW = Symbol("slow");

export function looksBroken(status: number, contentType: string, body: ArrayBuffer | null): boolean {
  if (status >= 500) return true;
  if (status === 200 && body && contentType.includes("text/html")) {
    return new TextDecoder().decode(body).includes("data-dgst=");
  }
  return false;
}

async function renderAndRead(render: () => Promise<Response>): Promise<Rendered> {
  try {
    const res = await render();
    const body = res.body ? await res.arrayBuffer() : null;
    const headers = new Headers(res.headers);
    headers.delete("content-length");
    const broken = looksBroken(res.status, headers.get("content-type") ?? "", body);
    const storable = (res.status === 200 || res.status === 404) && !headers.has("set-cookie");
    return { status: res.status, headers, body, good: storable && !broken, broken };
  } catch (err) {
    console.error("page render threw", err);
    return { status: 500, headers: new Headers({ "content-type": "text/plain" }), body: null, good: false, broken: true };
  }
}

function build(r: Rendered, cacheControl: string | null): Response {
  const res = new Response(r.body, { status: r.status, headers: r.headers });
  if (cacheControl) res.headers.set("Cache-Control", cacheControl);
  return res;
}

function store(cache: PageCache, key: Request, backupKey: Request | null, r: Rendered): Promise<unknown> {
  return Promise.all([
    cache.put(key, build(r, `public, max-age=${EDGE_TTL}`)),
    backupKey ? cache.put(backupKey, build(r, `public, max-age=${BACKUP_TTL}`)) : null,
  ]).catch((err) => console.error("page cache put failed", err));
}

export function forBrowser(res: Response, state: string, maxAge = BROWSER_TTL): Response {
  const r = new Response(res.body, res);
  r.headers.set("Cache-Control", `public, max-age=${maxAge}`);
  r.headers.set("X-Reqcheck-Cache", state);
  return r;
}

function serveStale(o: ServeOptions, backup: Response, why: string): Response {
  const forSlot = backup.clone();
  forSlot.headers.set("Cache-Control", `public, max-age=${STALE_TTL}`);
  forSlot.headers.set("X-Reqcheck-Stale", why);
  o.waitUntil(o.cache.put(o.key, forSlot).catch(() => {}));
  console.warn(`page served stale (${why})`);
  return forBrowser(backup, "STALE", STALE_BROWSER_TTL);
}

export async function servePage(o: ServeOptions): Promise<Response> {
  const hit = await o.cache.match(o.key);
  if (hit) {
    return hit.headers.has("X-Reqcheck-Stale")
      ? forBrowser(hit, "STALE", STALE_BROWSER_TTL)
      : forBrowser(hit, "HIT");
  }

  const attempt = renderAndRead(o.render);
  let backupP: Promise<Response | undefined> | null = null;
  const allowStale = o.allowStale ?? true;
  const backup = () =>
    (backupP ??= allowStale ? o.cache.match(o.backupKey).catch(() => undefined) : Promise.resolve(undefined));

  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<typeof SLOW>((resolve) => {
    timer = setTimeout(() => resolve(SLOW), o.slowMs ?? SLOW_MS);
  });
  let first = await Promise.race([attempt, slow]);
  clearTimeout(timer);

  if (first === SLOW) {
    const b = await backup();
    if (b) {
      // Let the slow render finish and refresh the cache if it succeeds.
      o.waitUntil(attempt.then((r) => (r.good ? store(o.cache, o.key, allowStale ? o.backupKey : null, r) : undefined)));
      return serveStale(o, b, "slow");
    }
    first = await attempt;
  }

  const r = first;
  if (r.good) {
    o.waitUntil(store(o.cache, o.key, allowStale ? o.backupKey : null, r));
    return forBrowser(build(r, null), "MISS");
  }
  if (r.broken) {
    const b = await backup();
    if (b) return serveStale(o, b, "error");
    return build(r, "no-store");
  }
  // Redirects, pages that set cookies, other statuses: pass through, not stored.
  return build(r, null);
}

// Which requests may be stored at all. Per-person and per-key paths never are.
export function cacheable(req: Request, url: URL): boolean {
  if (req.method !== "GET") return false;
  if (url.pathname.startsWith("/_next/") || url.pathname.startsWith("/api/")) return false;
  // Public API: per-key answers, never stored (also covered by the authorization header check below).
  if (/^\/v1(\/|$)/.test(url.pathname)) return false;
  if (url.searchParams.has("_rsc")) return false;
  // Accounts: per-person responses (cookies, redirects). Never cache.
  if (/^\/(auth|login|signup|welcome|account|dashboard|invite|notifications)(\/|$)/.test(url.pathname)) return false;
  const h = req.headers;
  if (h.has("rsc") || h.has("next-router-prefetch") || h.has("next-router-state-tree") || h.has("next-action")) return false;
  if (h.has("authorization")) return false;
  return true;
}
