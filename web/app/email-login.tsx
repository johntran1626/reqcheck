"use client";
// "Continue with email": email -> 6-digit code -> (new people) username step.
// Both Supabase calls run in the browser, so Supabase's per-IP rate limits and
// its Turnstile check see the visitor's IP (from our Worker every visitor would
// share one). verifyOtp() stores the session in the same cookies the server
// reads; /auth/finish then does what the OAuth callback does.
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createBrowserClient } from "@supabase/ssr";
import { RESEND_SECONDS, cleanCode, cleanEmail, emailLoginMessage } from "@/lib/email-login";
import { useLastLogin } from "./auth-buttons";
import { ProviderIcon } from "./provider-icon";
import { useTurnstile } from "./use-turnstile";

type Props = { next: string; supabaseUrl: string; supabaseKey: string; siteKey: string };

export function EmailLogin({ next, supabaseUrl, supabaseKey, siteKey }: Props) {
  const supabase = useMemo(() => createBrowserClient(supabaseUrl, supabaseKey), [supabaseUrl, supabaseKey]);
  const last = useLastLogin();
  const { box, reset } = useTurnstile(siteKey, "login");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [sentAt, setSentAt] = useState(0);
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Countdown for "Send a new code" while the code step is showing.
  useEffect(() => {
    if (!sentTo) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [sentTo]);
  const wait = sentTo ? Math.max(0, RESEND_SECONDS - Math.floor((now - sentAt) / 1000)) : 0;

  // Supabase checks the Turnstile token itself (Attack Protection > CAPTCHA).
  const captchaToken = () => box.current?.querySelector<HTMLInputElement>('input[name="cf-turnstile-response"]')?.value ?? "";

  async function send(email: string) {
    const token = captchaToken();
    if (!token) {
      setError("Checking that you're not a bot. Please try again in a moment.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { error: err } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true, captchaToken: token } });
      if (err) {
        setError(emailLoginMessage(err.code, err.status));
        return;
      }
      const t = Date.now();
      setSentTo(email);
      setSentAt(t);
      setNow(t);
    } catch {
      setError(emailLoginMessage(null));
    } finally {
      reset(); // a token works once
      setBusy(false);
    }
  }

  async function onEmail(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = cleanEmail(new FormData(e.currentTarget).get("email"));
    if (!email) return setError("Please enter a valid email address.");
    await send(email);
  }

  async function onCode(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!sentTo) return;
    const code = cleanCode(new FormData(e.currentTarget).get("code"));
    if (!code) return setError("Enter the 6-digit code from the email.");
    setBusy(true);
    setError(null);
    try {
      const { error: err } = await supabase.auth.verifyOtp({ email: sentTo, token: code, type: "email" });
      if (err) {
        setError(emailLoginMessage(err.code, err.status));
        setBusy(false);
        return;
      }
    } catch {
      setError(emailLoginMessage(null));
      setBusy(false);
      return;
    }
    // Stay "busy" while the browser moves on. A full load on purpose: the target
    // is a route handler that sets a cookie and redirects, not a page.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/auth/finish?via=email&next=${encodeURIComponent(next)}`);
  }

  return (
    <div className="email-login">
      {sentTo ? (
        <form onSubmit={onCode} className="auth-form" noValidate>
          <p className="email-sent">
            We sent a code to <strong>{sentTo}</strong>. It can take a minute to arrive; check spam too.
          </p>
          <label>
            <span>Code from the email</span>
            <input name="code" className="auth-input code-input" inputMode="numeric" autoComplete="one-time-code"
              maxLength={13} placeholder="123456" required autoFocus spellCheck={false} />
          </label>
          {error ? <p className="notice" role="alert">{error}</p> : null}
          <button type="submit" className="btn-ink auth-submit" disabled={busy}>{busy ? "Checking…" : "Log in"}</button>
          <p className="fine email-actions">
            <button type="button" className="auth-link" disabled={busy || wait > 0} onClick={() => send(sentTo)}>
              {wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}
            </button>
            <button type="button" className="auth-link" disabled={busy} onClick={() => { setSentTo(null); setError(null); }}>
              Use a different email
            </button>
          </p>
        </form>
      ) : (
        <form onSubmit={onEmail} className="auth-form" noValidate>
          <label>
            <span>Email</span>
            <input name="email" type="email" className="auth-input" autoComplete="email" maxLength={254} required
              placeholder="you@example.com" spellCheck={false} autoCapitalize="none" />
          </label>
          {error ? <p className="notice" role="alert">{error}</p> : null}
          <button type="submit" className="auth-btn" disabled={busy}>
            <ProviderIcon provider="email" />
            <span>{busy ? "Sending…" : "Email me a code"}</span>
            {last === "email" && <em className="last-used">Last used</em>}
          </button>
        </form>
      )}
      <div ref={box} className="turnstile" />
    </div>
  );
}
