import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { AUTH_ENABLED, safeNext } from "@/lib/auth-config";
import { getProfile } from "@/lib/db";
import { suggestUsername } from "@/lib/username";
import { UsernameForm } from "./username-form";

export const metadata: Metadata = { title: "Choose a username", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: PageProps<"/welcome">) {
  if (!AUTH_ENABLED) notFound();
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : undefined);
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (await getProfile(user.id)) redirect(next);
  return (
    <section className="auth-card">
      <h1>Choose a username</h1>
      <p className="muted">Last step. Your account is created when you pick one.</p>
      <UsernameForm next={next} suggestion={suggestUsername(user.app_metadata?.provider, user.user_metadata, user.email)} />
    </section>
  );
}
