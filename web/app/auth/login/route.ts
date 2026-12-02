// Starts Google / GitHub sign-in: GET /auth/login?provider=github&next=/path
import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/auth";
import { AUTH_ENABLED, isProvider, safeNext } from "@/lib/auth-config";

export async function GET(req: NextRequest) {
  const { origin, searchParams } = new URL(req.url);
  if (!AUTH_ENABLED) return new NextResponse("Not found", { status: 404 });
  const provider = searchParams.get("provider");
  const next = safeNext(searchParams.get("next"));
  const supabase = await supabaseServer();
  if (!isProvider(provider) || !supabase) return NextResponse.redirect(`${origin}/login?error=setup`);
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`, skipBrowserRedirect: true },
  });
  if (error || !data.url) return NextResponse.redirect(`${origin}/login?error=setup`);
  return NextResponse.redirect(data.url);
}
