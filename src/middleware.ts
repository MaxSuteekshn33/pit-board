import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const PUBLIC_PREFIXES = ["/login", "/scoreboard", "/auth/", "/api/cron/"];
const ONBOARDED_COOKIE = "pb_onboarded";
const MAX_AGE = 60 * 60 * 24 * 30;

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: { maxAge: MAX_AGE },
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(toSet) {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  // Refreshes the session cookie when needed. Do not put code between
  // createServerClient and getUser.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname, search } = request.nextUrl;
  const isPublic = PUBLIC_PREFIXES.some((p) => pathname === p.replace(/\/$/, "") || pathname.startsWith(p));

  const redirectTo = (path: string) => {
    const res = NextResponse.redirect(new URL(path, request.url));
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  };

  if (!user) {
    if (isPublic) return response;
    return redirectTo(`/login?next=${encodeURIComponent(pathname + search)}`);
  }

  if (pathname === "/login") {
    const next = request.nextUrl.searchParams.get("next");
    const safe = next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/login");
    return redirectTo(safe ? next : "/");
  }

  // First login: complete the profile once. A cookie avoids a database
  // round trip on every request after that.
  if (!isPublic && pathname !== "/welcome" && request.cookies.get(ONBOARDED_COOKIE)?.value !== user.id) {
    const { data } = await supabase.from("profiles").select("onboarded_at").eq("id", user.id).maybeSingle();
    if (!data?.onboarded_at) {
      return redirectTo(`/welcome?next=${encodeURIComponent(pathname + search)}`);
    }
    response.cookies.set(ONBOARDED_COOKIE, user.id, { maxAge: MAX_AGE, httpOnly: true, sameSite: "lax", path: "/" });
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
