// Shared by server and client code (no secrets here).
// NEXT_PUBLIC_AUTH_ENABLED=1 is inlined at BUILD time: `npm run dev` sets it
// (scripts/dev.mjs) and so do `deploy`, `preview` and `upload` (package.json).
// Without it the login buttons are hidden and /login, /signup, /welcome and
// /auth/* answer 404. The Worker also needs the SUPABASE_URL and
// SUPABASE_PUBLISHABLE_KEY secrets (both public by design).
export const AUTH_ENABLED = process.env.NEXT_PUBLIC_AUTH_ENABLED === "1";

export const AUTH_PROVIDERS = ["google", "github"] as const;
export type AuthProvider = (typeof AUTH_PROVIDERS)[number];
export const PROVIDER_LABEL: Record<AuthProvider, string> = { google: "Google", github: "GitHub" };

// Every way to log in: the OAuth providers plus a one-time code by email.
// "email" is also Supabase's identity provider name for code logins.
export const LOGIN_METHODS = [...AUTH_PROVIDERS, "email"] as const;
export type LoginMethod = (typeof LOGIN_METHODS)[number];
export const METHOD_LABEL: Record<LoginMethod, string> = { ...PROVIDER_LABEL, email: "Email code" };

// Plain (not httpOnly) cookie holding the method of the last successful
// login, so the login page can mark it "Last used" after a sign-out.
export const LAST_LOGIN_COOKIE = "rc_last_login";

export const isProvider = (v: unknown): v is AuthProvider =>
  typeof v === "string" && (AUTH_PROVIDERS as readonly string[]).includes(v);

export const isLoginMethod = (v: unknown): v is LoginMethod =>
  typeof v === "string" && (LOGIN_METHODS as readonly string[]).includes(v);

// Only same-site paths: blocks "//evil.com", "/\evil.com" and absolute URLs.
export function safeNext(v: unknown): string {
  return typeof v === "string" && /^\/(?![/\\])/.test(v) && v.length <= 300 ? v : "/";
}

export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
