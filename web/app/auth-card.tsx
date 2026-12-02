// Shared body of /login and /signup: Google, GitHub, then "Continue with email".
import type { ReactNode } from "react";
import { emailLoginConfig } from "@/lib/auth";
import { AuthButtons } from "./auth-buttons";
import { EmailLogin } from "./email-login";

export async function AuthCard({ title, next, error, footer }: { title: string; next: string; error: unknown; footer: ReactNode }) {
  const email = await emailLoginConfig();
  return (
    <section className="auth-card">
      <h1>{title}</h1>
      <p className="muted">
        {email ? "Use Google, GitHub or a code we email you." : "Use your Google or GitHub account."} You pick a username
        next. No passwords.
      </p>
      {error ? <p className="notice" role="alert">{error === "setup" ? "Sign-in isn't set up yet on this server." : "That sign-in didn't work. Please try again."}</p> : null}
      <AuthButtons next={next} />
      {email ? (
        <>
          <p className="auth-or" aria-hidden="true"><span>or</span></p>
          <EmailLogin next={next} {...email} />
        </>
      ) : null}
      <p className="fine">{footer}</p>
    </section>
  );
}
