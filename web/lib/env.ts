// Reads a Worker variable/secret (Cloudflare context first, then process.env
// for `next dev`). Shared by Turnstile and the job chat.
import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export async function readEnv(name: string): Promise<string | undefined> {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const v = (env as unknown as Record<string, unknown>)[name];
    if (typeof v === "string" && v) return v;
  } catch {
    // not running on Cloudflare (plain next dev without the OpenNext shim)
  }
  return process.env[name] || undefined;
}
