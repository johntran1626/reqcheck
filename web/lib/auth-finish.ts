// Last step of every login (Google / GitHub callback and email code): remember
// the method for the "Last used" marker, then send people without a username
// to /welcome (an account without one is "not finished").
import "server-only";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import type { User } from "@supabase/supabase-js";
import { LAST_LOGIN_COOKIE, type LoginMethod } from "./auth-config";
import { getProfile } from "./db";

export async function finishLogin(origin: string, next: string, user: User, via: LoginMethod | null): Promise<NextResponse> {
  if (via) {
    (await cookies()).set(LAST_LOGIN_COOKIE, via, {
      path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", secure: origin.startsWith("https:"),
    });
  }
  let username: string | null = null;
  try {
    username = await getProfile(user.id);
  } catch {
    // Database unreachable: let them in; /welcome re-checks on the next visit.
    return NextResponse.redirect(`${origin}${next}`);
  }
  return NextResponse.redirect(username ? `${origin}${next}` : `${origin}/welcome?next=${encodeURIComponent(next)}`);
}
