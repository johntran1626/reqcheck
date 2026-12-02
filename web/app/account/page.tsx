import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { AUTH_ENABLED, METHOD_LABEL, isLoginMethod, type LoginMethod } from "@/lib/auth-config";
import { getProfile } from "@/lib/db";
import { UsernameEdit } from "./username-edit";
import { ProviderIcon } from "../provider-icon";
import Link from "next/link";
import { PLANS } from "@/lib/waitlist";

export const metadata: Metadata = { title: "Account", robots: { index: false, follow: false } };

export default async function Page() {
  if (!AUTH_ENABLED) notFound();
  // Per-person page: never prerender at build time (it reads the session
  // cookie; prerendered, the live page failed with DYNAMIC_SERVER_USAGE).
  await connection();
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/account");
  const username = await getProfile(user.id);
  if (!username) redirect("/welcome?next=/account");
  // The linked sign-in methods (user.identities). An email code to an existing
  // account's address also works but adds no identity, so it isn't listed
  // (only show what the account was set up with).
  const methods = [...new Set([...(user.identities ?? []).map((i) => i.provider), user.app_metadata?.provider])]
    .filter(isLoginMethod) as LoginMethod[];
  // Everyone is on Free until paid plans exist (organizations + subscriptions +
  // Stripe, planned); then this comes from the person's subscription.
  const plan = PLANS.find((p) => p.id === "free")!;
  return (
    <section className="account-card">
      <h1>Account</h1>
      <dl className="account-list">
        <div><dt>Username</dt><UsernameEdit username={username} /></div>
        <div><dt>Plan</dt><dd className="plan-row">{plan.name}
          <Link href="/pricing" className="plan-arrow" aria-label="See all plans" title="See all plans">↗</Link></dd></div>
        <div><dt>Email</dt><dd>{user.email || "Not shared by your provider"}</dd></div>
        <div><dt>Log in with</dt><dd className="login-methods">{methods.length ? methods.map((m) => (
          <span key={m} className="with-icon"><ProviderIcon provider={m} size={22} />{METHOD_LABEL[m]}</span>
        )) : "Unknown"}</dd></div>
        <div><dt>Member since</dt><dd>{new Date(user.created_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })}</dd></div>
      </dl>
      <form action="/auth/logout" method="post"><button type="submit" className="btn-ink auth-submit btn-danger" style={{ padding: "0 22px" }}>Log out</button></form>
    </section>
  );
}
