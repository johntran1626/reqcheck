// "Continue with email": a one-time code sent by Supabase Auth (no passwords,
// no links). Pure helpers, shared by the login form and the tests.
// (No imports: node --test loads this file directly.)

// Loose on purpose: the real check is that the code arrives. Rejects only
// what can't be an address (spaces, no "@", no dot in the domain, too long).
export function cleanEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim().toLowerCase();
  if (s.length > 254) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : null;
}

// Supabase sends 6 digits by default (the length is a project setting, 6–10).
// People paste "123 456" or "123-456"; keep the digits only.
export function cleanCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.replace(/[\s-]/g, "");
  return /^\d{6,10}$/.test(s) ? s : null;
}

// Seconds to wait before asking for another code (Supabase's default per-address
// cooldown is 60 s; asking sooner only returns an error).
export const RESEND_SECONDS = 60;

// Supabase AuthError -> a sentence for the person. `code` is AuthError.code,
// `status` the HTTP status. Unknown errors get a generic line (never the raw
// server text, which can be technical or reveal settings).
export function emailLoginMessage(code: unknown, status?: number): string {
  switch (code) {
    case "over_email_send_rate_limit":
      return "We just sent you a code. Please wait a minute before asking for a new one.";
    case "over_request_rate_limit":
      return "Too many tries. Please wait a few minutes and try again.";
    case "captcha_failed":
      return "The bot check didn't pass. Please try again.";
    case "otp_expired":
      return "That code is wrong or has expired. Check the newest email, or send a new code.";
    case "email_address_invalid":
      return "That email address can't receive mail. Please check it.";
    case "user_banned":
      return "This account can't log in. Email support@getreqcheck.com if this is a mistake.";
    case "signup_disabled":
    case "otp_disabled":
    case "email_provider_disabled":
    case "email_address_not_authorized":
      return "Email login isn't available right now. Please use Google or GitHub.";
  }
  if (status === 429) return "Too many tries. Please wait a few minutes and try again.";
  return "Something went wrong. Please try again.";
}
