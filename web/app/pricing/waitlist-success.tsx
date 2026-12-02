"use client";
import { useEffect, useRef } from "react";

// Shown in place of the form after a successful sign-up: green check + "Submitted".
export function WaitlistSuccess({ message }: { message?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The form was taller than this box; keep the confirmation in view.
    ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, []);
  return (
    <div ref={ref} className="wl-success" role="status">
      <div className="wl-success-head">
        <svg className="wl-success-icon" width="40" height="40" viewBox="0 0 56 56" aria-hidden="true">
          <circle cx="28" cy="28" r="28" fill="#1F9D55" />
          <path d="M16.5 29.5l8 8 15-17" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <h2 className="display-sm">Submitted. You&apos;re on the waitlist.</h2>
      </div>
      <p className="wl-success-text">{message}</p>
    </div>
  );
}
