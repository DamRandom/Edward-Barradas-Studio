import { NextResponse, type NextRequest } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  verifyActiveAdminSession,
} from "@/app/lib/admin/session";

/**
 * Next.js 16 proxy guard for /admin routes.
 *
 * Cryptographically verifies the signed session cookie AND validates its
 * active sessionVersion/credential fingerprint against the private Sanity
 * credential record BEFORE any /admin/* page or layout runs.
 * Invalid, tampered, expired, or rotated-out cookies receive an immediate 307
 * redirect to /admin/login without streaming any protected RSC payload.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isLoginPage = pathname === "/admin/login";
  const rawToken = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  const validSession = isLoginPage
    ? null
    : await verifyActiveAdminSession(rawToken);

  if (!isLoginPage && !validSession) {
    const loginUrl = new URL("/admin/login", request.url);
    const redirectResponse = NextResponse.redirect(loginUrl);
    redirectResponse.headers.set("Cache-Control", "no-store");
    redirectResponse.headers.set("X-Robots-Tag", "noindex, nofollow");
    if (rawToken) {
      redirectResponse.cookies.set(ADMIN_SESSION_COOKIE, "", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 0,
      });
    }
    return redirectResponse;
  }

  const response = NextResponse.next();
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = {
  matcher: ["/admin/:path*"],
};
