"use client";
// "Request a company": a button that opens a popup on the same page (native <dialog>).
// Company name + optional "what they do" + Send. Works logged out.
import { useActionState, useEffect, useRef, useState } from "react";
import { requestCompanyByName, type CompanyRequestState } from "./request-actions";
import { useTurnstile } from "../use-turnstile";
import { SpinButton } from "@/app/ui/spin-button";
import { MAX_COMPANY, MAX_DETAILS } from "@/lib/request-email";

function RequestForm({ siteKey, onDone }: { siteKey: string; onDone: () => void }) {
  const [state, action, pending] = useActionState<CompanyRequestState, FormData>(requestCompanyByName, { status: "idle" });
  const { box, reset } = useTurnstile(siteKey, "request_company_name");
  useEffect(() => {
    if (state.status === "error") reset(); // a token is single-use
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  if (state.status === "ok") {
    return (
      <div className="req-form">
        <p className="notice" role="status">{state.message}</p>
        <button type="button" className="btn btn-dark" onClick={onDone}>Close</button>
      </div>
    );
  }
  return (
    <form action={action} className="req-form">
      <label className="req-label">Company
        <input name="company" type="text" required maxLength={MAX_COMPANY} autoComplete="off" autoFocus />
      </label>
      <label className="req-label"><span>Description <span className="req-opt">(optional)</span></span>
        <textarea name="details" rows={3} maxLength={MAX_DETAILS} />
      </label>
      <div ref={box} className="turnstile" />
      {state.status === "error" && <p className="error" role="alert">{state.message}</p>}
      <div className="req-actions">
        <button type="button" className="btn req-cancel" onClick={onDone}>Cancel</button>
        <SpinButton type="submit" className="btn btn-dark" disabled={pending} loading={pending}>Send</SpinButton>
      </div>
    </form>
  );
}

export function RequestCompany({ siteKey, label = "Request a company", className = "btn btn-dark" }: {
  siteKey: string | null; label?: string; className?: string;
}) {
  const dlg = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  if (!siteKey) return null; // bot check not configured: no form (fails closed)
  const close = () => dlg.current?.close();
  return (
    <>
      <button type="button" className={className} onClick={() => { setOpen(true); dlg.current?.showModal(); }}>{label}</button>
      <dialog ref={dlg} className="req-dialog" aria-labelledby="req-title" onClose={() => setOpen(false)}
        onClick={(e) => { if (e.target === dlg.current) close(); }}>
        <h2 id="req-title" className="req-title">Request a company</h2>
        <p className="req-lede">Tell us which company&apos;s job board you want us to track.</p>
        {open && <RequestForm siteKey={siteKey} onDone={close} />}
      </dialog>
    </>
  );
}
