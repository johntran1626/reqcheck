import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/auth";
import { AUTH_ENABLED } from "@/lib/auth-config";

// POST only (a link or image tag can't log someone out). The last-used cookie
// stays on purpose: it is what marks "Last used" on the login page.
export async function POST(req: NextRequest) {
  if (!AUTH_ENABLED) return new NextResponse("Not found", { status: 404 });
  const supabase = await supabaseServer();
  await supabase?.auth.signOut();
  return NextResponse.redirect(new URL("/", req.url), 303);
}
