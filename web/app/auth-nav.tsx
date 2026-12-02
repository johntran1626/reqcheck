"use client";
// Header account area. The page HTML is the same for everybody (so the edge
// cache can keep it); this asks /auth/me after load who is signed in.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";

type Me = { username: string | null } | null;

export function AuthNav() {
  const [me, setMe] = useState<Me | undefined>(undefined); // undefined = still asking
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    fetch("/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { user: null }))
      .then((j: { user: Me }) => live && setMe(j.user))
      .catch(() => live && setMe(null));
    return () => { live = false; };
  }, []);

  // Close the menu on an outside click or Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  // Same size while loading, so the header does not jump.
  if (me === undefined) return <div className="auth-nav" style={{ visibility: "hidden" }} aria-hidden="true"><span className="auth-link">Log in</span><span className="nav-cta">Sign up</span></div>;
  if (me === null) {
    return (
      <div className="auth-nav">
        <Link href="/login" className="auth-link">Log in</Link>
        <Link href="/signup" className="nav-cta">Sign up</Link>
      </div>
    );
  }
  return (
    <div className="auth-nav auth-menu" ref={box}>
      <button type="button" className="auth-link auth-trigger" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        My profile <span aria-hidden="true" className="auth-caret">▾</span>
      </button>
      {open && (
        <div className="auth-dropdown" role="menu">
          <Link href="/account" role="menuitem" onClick={() => setOpen(false)}>Account</Link>
          <form action="/auth/logout" method="post"><button type="submit" role="menuitem">Log out</button></form>
        </div>
      )}
    </div>
  );
}
