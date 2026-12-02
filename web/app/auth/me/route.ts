// Who is signed in? Called by the header after page load, so the pages
// themselves stay identical for everyone (and edge-cacheable).
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { AUTH_ENABLED } from "@/lib/auth-config";
import { getProfile } from "@/lib/db";

export async function GET() {
  const headers = { "Cache-Control": "private, no-store" };
  if (!AUTH_ENABLED) return new NextResponse("Not found", { status: 404, headers });
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ user: null }, { headers });
  let username: string | null = null;
  try {
    username = await getProfile(user.id);
  } catch {
    // leave null
  }
  return NextResponse.json({ user: { username } }, { headers });
}
