"use client";
// Cloudflare Turnstile widget (explicit render, so it also works after a
// client-side navigation). Used by "Request this company" and the waitlist.
// The widget adds a hidden `cf-turnstile-response` field to its form.
import { useEffect, useRef } from "react";

type Turnstile = {
  render(el: HTMLElement, opts: { sitekey: string; size?: string; action?: string; appearance?: string }): string;
  reset(id: string): void;
  remove(id: string): void;
};
declare global {
  interface Window { turnstile?: Turnstile }
}

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

function loadTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  return new Promise((resolve, reject) => {
    let s = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT}"]`);
    if (!s) {
      s = document.createElement("script");
      s.src = SCRIPT;
      s.async = true;
      document.head.appendChild(s);
    }
    s.addEventListener("load", () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile"))));
    s.addEventListener("error", () => reject(new Error("turnstile")));
  });
}

// Returns the element ref to render into and a reset() for after a failed
// submit (a token is single-use).
export function useTurnstile(siteKey: string, action: string) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadTurnstile()
      .then((t) => {
        if (cancelled || !box.current || widget.current) return;
        // interaction-only: invisible unless Cloudflare needs a click, so the
        // form has no empty 65px box (or "Verifying…") for most visitors.
        widget.current = t.render(box.current, { sitekey: siteKey, size: "flexible", action, appearance: "interaction-only" });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [siteKey, action]);

  const reset = () => {
    if (widget.current) window.turnstile?.reset(widget.current);
  };
  return { box, reset };
}
