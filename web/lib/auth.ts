// Server-side Supabase Auth (Google / GitHub sign-in). Sessions live in
// httpOnly cookies set by @supabase/ssr. Only the project URL and the
// *publishable* key are needed (both are public by design); the service-role
// key is never used by the site.
import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { readEnv } from "./env";
import { AUTH_ENABLED } from "./auth-config";

export async function supabaseServer(): Promise<SupabaseClient | null> {
  if (!AUTH_ENABLED) return null;
  const [url, key] = await Promise.all([readEnv("SUPABASE_URL"), readEnv("SUPABASE_PUBLISHABLE_KEY")]);
  if (!url || !key) return null;
  const store = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Called from a Server Component (cookies are read-only there). Fine:
          // route handlers and server actions are where sessions get written.
        }
      },
    },
  });
}

// What the browser needs for "Continue with email": the Supabase URL and
// publishable key (public by design) and the Turnstile site key, whose secret
// Supabase holds (Attack Protection > CAPTCHA). Null = hide the email option.
export async function emailLoginConfig(): Promise<{ supabaseUrl: string; supabaseKey: string; siteKey: string } | null> {
  if (!AUTH_ENABLED) return null;
  const [supabaseUrl, supabaseKey, siteKey] = await Promise.all([
    readEnv("SUPABASE_URL"), readEnv("SUPABASE_PUBLISHABLE_KEY"),
    // Real key only: Cloudflare's test key never passes Supabase's check.
    readEnv("TURNSTILE_SITE_KEY").then((k) => k ?? process.env.LOGIN_TURNSTILE_SITE_KEY),
  ]);
  return supabaseUrl && supabaseKey && siteKey ? { supabaseUrl, supabaseKey, siteKey } : null;
}

// getUser() asks Supabase to verify the token (never trust the cookie alone).
export async function getSessionUser(): Promise<User | null> {
  const supabase = await supabaseServer();
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
}
