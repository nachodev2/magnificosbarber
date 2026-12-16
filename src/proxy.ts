import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Chequeo OPTIMISTA del panel: si no hay cookie de sesión, al login.
 * No valida la sesión contra la base: eso lo hace `requireAdmin()` en cada página y acción.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/admin/login") return NextResponse.next();

  const hasSession = getSessionCookie(request, { cookiePrefix: "mb" });
  if (!hasSession) {
    const url = new URL("/admin/login", request.url);
    if (pathname !== "/admin") url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*"],
};
