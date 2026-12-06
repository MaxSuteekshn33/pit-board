import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/auth/domain";

// Handles Google OAuth (?code=) and email magic links (?token_hash=&type=).
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = safeNext(url.searchParams.get("next"));
  const fail = (reason: string, detail?: string) => {
    if (detail) console.error(`[auth/callback] ${reason}: ${detail}`);
    return redirectFail(reason);
  };
  const redirectFail = (reason: string) => NextResponse.redirect(new URL(`/login?error=${reason}&next=${encodeURIComponent(next)}`, request.url));

  // Supabase passes trigger failures back as error_description (e.g. a
  // Google account from another domain blocked by the database trigger).
  const errDesc = url.searchParams.get("error_description") ?? url.searchParams.get("error");
  if (errDesc) return fail(/database error|saving new user|iift/i.test(errDesc) ? "domain" : "link", errDesc);

  const supabase = await createClient();
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return fail(/database error|saving new user/i.test(error.message) ? "domain" : "link", error.message);
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) return fail("link", error.message);
  } else {
    return fail("link", "no code or token_hash");
  }
  return NextResponse.redirect(new URL(next, request.url));
}
