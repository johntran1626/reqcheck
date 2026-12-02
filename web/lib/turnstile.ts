// Cloudflare Turnstile (free bot check) for "Request this company".
// Keys: TURNSTILE_SITE_KEY (wrangler.jsonc vars, public) and TURNSTILE_SECRET_KEY
// (`npx wrangler secret put TURNSTILE_SECRET_KEY`). Without them in production
// the request button is not shown (fail closed). `next dev` uses Cloudflare's
// documented test keys, which always pass.
import "server-only";
import { readEnv } from "./env";

const TEST_SITE_KEY = "1x00000000000000000000AA";
const TEST_SECRET_KEY = "1x0000000000000000000000000000000AA";

const env = readEnv;

const isDev = process.env.NODE_ENV === "development";

export async function turnstileSiteKey(): Promise<string | null> {
  return (await env("TURNSTILE_SITE_KEY")) ?? (isDev ? TEST_SITE_KEY : null);
}

// True only when Cloudflare confirms the token. Network errors count as failed.
export async function verifyTurnstile(token: string, ip: string | null): Promise<boolean> {
  const secret = (await env("TURNSTILE_SECRET_KEY")) ?? (isDev ? TEST_SECRET_KEY : null);
  if (!secret || !token || token.length > 2048) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set("remoteip", ip);
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}
