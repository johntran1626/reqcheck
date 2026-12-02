// npm test  (node --test, no dependencies)
import { test } from "node:test";
import assert from "node:assert/strict";
import { servePage, looksBroken, type PageCache } from "../lib/edge-cache.ts";

class FakeCache implements PageCache {
  store = new Map<string, Response>();
  async match(key: Request) {
    const r = this.store.get(key.url);
    return r ? r.clone() : undefined;
  }
  async put(key: Request, res: Response) {
    this.store.set(key.url, res);
  }
}

const KEY = new Request("https://x.test/jobs?__v=1");
const BACKUP = new Request("https://x.test/jobs?__v=1&__slot=backup");
const html = (s: string, status = 200, extra: Record<string, string> = {}) =>
  new Response(`<html>${s}</html>`, { status, headers: { "content-type": "text/html; charset=utf-8", ...extra } });

async function run(cache: FakeCache, render: () => Promise<Response>, slowMs = 50) {
  const pending: Promise<unknown>[] = [];
  const res = await servePage({ cache, key: KEY, backupKey: BACKUP, render, waitUntil: (p) => pending.push(p), slowMs });
  await Promise.all(pending);
  return { res, text: await res.text(), state: res.headers.get("X-Reqcheck-Cache") };
}

const delay = <T>(ms: number, v: () => T) => new Promise<T>((r) => setTimeout(() => r(v()), ms));

test("good render: MISS, stored fresh + backup, then HIT", async () => {
  const c = new FakeCache();
  const a = await run(c, async () => html("v1"));
  assert.equal(a.state, "MISS");
  assert.equal(a.text, "<html>v1</html>");
  assert.ok(c.store.has(KEY.url) && c.store.has(BACKUP.url));
  assert.match(c.store.get(BACKUP.url)!.headers.get("cache-control")!, /max-age=604800/);
  const b = await run(c, async () => { throw new Error("should not render"); });
  assert.equal(b.state, "HIT");
  assert.equal(b.text, "<html>v1</html>");
});

test("failed section (data-dgst) with backup → STALE backup, error never stored", async () => {
  const c = new FakeCache();
  await c.put(BACKUP, html("good"));
  const r = await run(c, async () => html('<div data-dgst="3658181713"></div>'));
  assert.equal(r.state, "STALE");
  assert.equal(r.text, "<html>good</html>");
  assert.equal(await c.store.get(BACKUP.url)!.clone().text(), "<html>good</html>");
  // fresh slot holds the stale copy briefly, marked stale
  const slot = c.store.get(KEY.url)!;
  assert.match(slot.headers.get("cache-control")!, /max-age=60/);
  const again = await run(c, async () => { throw new Error("no render"); });
  assert.equal(again.state, "STALE");
});

test("500 and thrown errors with backup → STALE", async () => {
  for (const render of [async () => html("boom", 500), async () => { throw new Error("db down"); }]) {
    const c = new FakeCache();
    await c.put(BACKUP, html("good"));
    const r = await run(c, render as () => Promise<Response>);
    assert.equal(r.state, "STALE");
    assert.equal(r.text, "<html>good</html>");
  }
});

test("error without backup → error passed through, no-store, nothing cached", async () => {
  const c = new FakeCache();
  const r = await run(c, async () => html('<div data-dgst="1"></div>'));
  assert.equal(r.res.status, 200);
  assert.equal(r.res.headers.get("cache-control"), "no-store");
  assert.equal(c.store.size, 0);
  const e = await run(c, async () => html("x", 503));
  assert.equal(e.res.status, 503);
  assert.equal(c.store.size, 0);
});

test("slow render with backup → STALE now, cache refreshed when it finishes", async () => {
  const c = new FakeCache();
  await c.put(BACKUP, html("old"));
  const r = await run(c, () => delay(120, () => html("new")), 30);
  assert.equal(r.state, "STALE");
  assert.equal(r.text, "<html>old</html>");
  // waitUntil'd render finished: both slots now hold the new page
  assert.equal(await c.store.get(KEY.url)!.clone().text(), "<html>new</html>");
  assert.equal(await c.store.get(BACKUP.url)!.clone().text(), "<html>new</html>");
});

test("slow render without backup → waits for it", async () => {
  const c = new FakeCache();
  const r = await run(c, () => delay(80, () => html("slow")), 20);
  assert.equal(r.state, "MISS");
  assert.equal(r.text, "<html>slow</html>");
});

test("slow render that then fails does not overwrite the backup", async () => {
  const c = new FakeCache();
  await c.put(BACKUP, html("old"));
  await run(c, () => delay(80, () => html('<p data-dgst="9"></p>')), 20);
  assert.equal(await c.store.get(BACKUP.url)!.clone().text(), "<html>old</html>");
});

test("redirects and set-cookie responses pass through, not stored", async () => {
  const c = new FakeCache();
  const r = await run(c, async () => new Response(null, { status: 307, headers: { location: "/x" } }));
  assert.equal(r.res.status, 307);
  assert.equal(r.res.headers.get("location"), "/x");
  const s = await run(c, async () => html("me", 200, { "set-cookie": "a=b" }));
  assert.equal(s.text, "<html>me</html>");
  assert.equal(c.store.size, 0);
});

test("404 is stored like before; xml is never checked for data-dgst", async () => {
  const c = new FakeCache();
  const r = await run(c, async () => html("not found", 404));
  assert.equal(r.state, "MISS");
  assert.ok(c.store.has(KEY.url));
  const body = new TextEncoder().encode("<x data-dgst=1/>").buffer as ArrayBuffer;
  assert.equal(looksBroken(200, "application/xml", body), false);
  assert.equal(looksBroken(200, "text/html", body), true);
});

test("allowStale false (/status): errors pass through, no backup kept", async () => {
  const c = new FakeCache();
  await c.put(BACKUP, html("old ok"));
  const pending: Promise<unknown>[] = [];
  const res = await servePage({ cache: c, key: KEY, backupKey: BACKUP, allowStale: false, slowMs: 20,
    render: async () => new Response("db_error", { status: 503 }), waitUntil: (p) => pending.push(p) });
  assert.equal(res.status, 503);
  const c2 = new FakeCache();
  await servePage({ cache: c2, key: KEY, backupKey: BACKUP, allowStale: false,
    render: async () => html("ok"), waitUntil: (p) => pending.push(p) });
  await Promise.all(pending);
  assert.ok(c2.store.has(KEY.url));
  assert.ok(!c2.store.has(BACKUP.url));
});

test("cacheable: pages yes; per-person paths, the API and authorized requests no", async () => {
  const { cacheable } = await import("../lib/edge-cache.ts");
  const c = (path: string, init: RequestInit = {}) => {
    const u = new URL("https://x.test" + path);
    return cacheable(new Request(u, init), u);
  };
  assert.equal(c("/jobs"), true);
  assert.equal(c("/"), true);
  for (const p of ["/account/api", "/dashboard", "/login", "/v1/jobs", "/v1/jobs/12", "/v1/changes?since=2026-12-01", "/v1"]) {
    assert.equal(c(p), false, p);
  }
  assert.equal(c("/v1x"), true); // only the /v1 path itself
  assert.equal(c("/jobs", { headers: { authorization: "Bearer x" } }), false);
  assert.equal(c("/jobs", { method: "POST" }), false);
});
