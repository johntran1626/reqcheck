import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AUTH_ENABLED, safeNext } from "@/lib/auth-config";
import { AuthCard } from "../auth-card";

export const metadata: Metadata = { title: "Sign up", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: PageProps<"/signup">) {
  if (!AUTH_ENABLED) notFound();
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : undefined);
  return (
    <AuthCard title="Create your account" next={next} error={sp.error}
      footer={<>Already have an account? <Link href="/login">Log in</Link></>} />
  );
}
