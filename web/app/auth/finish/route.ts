// After an email code is accepted. The browser called verifyOtp() itself (so
// Supabase's per-IP limits see the visitor, not our Worker) and the session
// cookies are already set; this reads them back through Supabase and finishes
// like the OAuth callback. GET /auth/finish?via=email&next=/path
import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { AUTH_ENABLED, isLoginMethod, safeNext } from "@/lib/auth-config";
import { finishLogin } from "@/lib/auth-finish";

export async function GET(req: NextRequest) {
  const { origin, searchParams } = new URL(req.url);
  if (!AUTH_ENABLED) return new NextResponse("Not found", { status: 404 });
  const next = safeNext(searchParams.get("next"));
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(`${origin}/login?error=failed`);
  const via = searchParams.get("via");
  return finishLogin(origin, next, user, isLoginMethod(via) ? via : null);
}
