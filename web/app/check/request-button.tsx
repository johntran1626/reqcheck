"use client";
// "Request this company" with a Cloudflare Turnstile check.
import { useActionState, useEffect } from "react";
import { requestCompany, type RequestState } from "./actions";
import { useTurnstile } from "../use-turnstile";

export function RequestButton({ provider, token, siteKey }: { provider: string; token: string; siteKey: string }) {
  const [state, action, pending] = useActionState<RequestState, FormData>(requestCompany, { status: "idle" });
  const { box, reset } = useTurnstile(siteKey, "request_company");

  // A token is single-use: get a fresh one after a failed attempt.
  useEffect(() => {
    if (state.status === "error") reset();
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  if (state.status === "ok") return <p className="notice" role="status">{state.message}</p>;

  return (
    <form action={action} className="request-form">
      <input type="hidden" name="provider" value={provider} />
      <input type="hidden" name="token" value={token} />
      <div ref={box} className="turnstile" />
      <button type="submit" className="btn-ink" disabled={pending}>{pending ? "Sending…" : "Request this company"}</button>
      {state.status === "error" && <p className="error" role="alert">{state.message}</p>}
    </form>
  );
}
