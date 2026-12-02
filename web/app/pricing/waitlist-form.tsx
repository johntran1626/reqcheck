"use client";
import { useActionState, useEffect } from "react";
import { joinWaitlistAction, type WaitlistState } from "./actions";
import { useTurnstile } from "../use-turnstile";
import { PLAN_CHOICES, ROLE_CHOICES } from "@/lib/waitlist";
import Link from "next/link";
import { WaitlistSuccess } from "./waitlist-success";

export function WaitlistForm({ siteKey, defaultPlan }: { siteKey: string; defaultPlan: string }) {
  const [state, action, pending] = useActionState<WaitlistState, FormData>(joinWaitlistAction, { status: "idle" });
  const { box, reset } = useTurnstile(siteKey, "waitlist");

  useEffect(() => {
    if (state.status === "error") reset();
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  if (state.status === "ok") return <WaitlistSuccess message={state.message} />;

  return (
    <form action={action} className="waitlist-form">
      <h2 className="display-sm">Join the waitlist</h2>
      <fieldset>
        <legend>Plan you&apos;re interested in</legend>
        <div className="radio-pills">
          {PLAN_CHOICES.map((p) => (
            <label key={p.id} className="toggle-pill">
              <input type="radio" name="plan" value={p.id} defaultChecked={p.id === defaultPlan} required />
              {p.label}
            </label>
          ))}
        </div>
      </fieldset>
      <label>
        <span>Email <span className="req" aria-hidden="true">*</span></span>
        <input type="email" name="email" required maxLength={254} autoComplete="email" />
      </label>
      <label>
        <span>What do you do? <span className="req" aria-hidden="true">*</span></span>
        <select name="role" required defaultValue="">
          <option value="" disabled>Choose one</option>
          {ROLE_CHOICES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
        </select>
      </label>
      <div className="two-col">
        <label>
          <span>Name <span className="muted">(optional)</span></span>
          <input type="text" name="name" maxLength={200} autoComplete="name" />
        </label>
        <label>
          <span>Company <span className="muted">(optional)</span></span>
          <input type="text" name="company" maxLength={200} autoComplete="organization" />
        </label>
      </div>
      <label>
        <span>What would you track? <span className="muted">(optional)</span></span>
        <textarea name="use_case" rows={3} maxLength={2000}
          placeholder="e.g. backend roles at Series B fintechs that stay open 60+ days" />
      </label>
      {/* Honeypot: hidden from people and screen readers. */}
      <div className="hp" aria-hidden="true">
        <label>Website <input type="text" name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <div ref={box} className="turnstile" />
      <button type="submit" className="btn-ink" disabled={pending}>{pending ? "Sending…" : "Join the waitlist"}</button>
      {state.status === "error" && <p className="error" role="alert">{state.message}</p>}
      <p className="muted small">
        We use your email only to tell you about ReqCheck plans. No spam, never sold or shared.{" "}
        <Link href="/privacy">Privacy policy</Link>.
      </p>
    </form>
  );
}
