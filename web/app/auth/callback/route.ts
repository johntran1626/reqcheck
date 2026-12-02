// Supabase sends the browser back here with ?code= after Google / GitHub. We
// swap it for a session cookie, then finishLogin() remembers the provider and
// sends new people to /welcome to pick a username.
import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/auth";
import { AUTH_ENABLED, isProvider, safeNext } from "@/lib/auth-config";
import { finishLogin } from "@/lib/auth-finish";

export async function GET(req: NextRequest) {
  const { origin, searchParams } = new URL(req.url);
  if (!AUTH_ENABLED) return new NextResponse("Not found", { status: 404 });
  const next = safeNext(searchParams.get("next"));
  const code = searchParams.get("code");
  const supabase = await supabaseServer();
  if (!code || !supabase) return NextResponse.redirect(`${origin}/login?error=failed`);

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return NextResponse.redirect(`${origin}/login?error=failed`);

  const provider = data.user.app_metadata?.provider;
  return finishLogin(origin, next, data.user, isProvider(provider) ? provider : null);
}
