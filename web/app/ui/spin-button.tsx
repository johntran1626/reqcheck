"use client";

import { useEffect, useState, type ButtonHTMLAttributes } from "react";

// A submit button that shows a small spinning ring after it is pressed, until the
// next page loads. For plain GET/POST forms (a full navigation). The label keeps
// its width so the button does not jump.
type Props = ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean };

// loading: pass it when the page knows the button is working (a pending state);
// leave it out for a plain form submit, where the press itself starts the spinner.
export function SpinButton({ className = "", children, onClick, loading, ...rest }: Props) {
  const [pressed, setBusy] = useState(false);
  const busy = loading ?? pressed;
  // Coming back with the browser's Back button restores the page as it was: reset.
  useEffect(() => {
    const reset = () => setBusy(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);
  return (
    <button
      {...rest}
      className={`${className}${busy ? " is-busy" : ""}`}
      aria-busy={busy || undefined}
      onClick={(e) => {
        onClick?.(e);
        if (loading === undefined && !e.defaultPrevented && e.currentTarget.form?.checkValidity()) setBusy(true);
      }}
    >
      <span className="spin-label">{children}</span>
      {busy && <span className="spinner" aria-hidden="true" />}
    </button>
  );
}
