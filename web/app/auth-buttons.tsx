"use client";
// "Continue with Google / GitHub". Plain <a> links (not next/link): the target
// is a route handler that redirects to the provider and must never be prefetched.
import { useSyncExternalStore } from "react";
import { LAST_LOGIN_COOKIE, PROVIDER_LABEL, isLoginMethod, type AuthProvider, type LoginMethod } from "@/lib/auth-config";
import { ProviderIcon } from "./provider-icon";

const noop = () => () => {};
const readLast = (): LoginMethod | null => {
  const m = document.cookie.match(new RegExp(`(?:^|; )${LAST_LOGIN_COOKIE}=([^;]*)`));
  return m && isLoginMethod(m[1]) ? m[1] : null;
};

// The method of the last successful login on this browser (null on the server).
export const useLastLogin = () => useSyncExternalStore(noop, readLast, () => null);

export function AuthButtons({ next }: { next: string }) {
  const last = useLastLogin();
  // Last used first, so it is the easy one to hit.
  const order: AuthProvider[] = last === "github" ? ["github", "google"] : ["google", "github"];
  return (
    <div className="auth-buttons">
      {order.map((p) => (
        <a key={p} className="auth-btn" href={`/auth/login?provider=${p}&next=${encodeURIComponent(next)}`}>
          <ProviderIcon provider={p} />
          <span>Continue with {PROVIDER_LABEL[p]}</span>
          {last === p && <em className="last-used">Last used</em>}
        </a>
      ))}
    </div>
  );
}
