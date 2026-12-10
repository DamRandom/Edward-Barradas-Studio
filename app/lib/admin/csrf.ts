import { NextResponse } from "next/server";

/**
 * Verifies that state-changing admin API requests originate from the same host
 * to mitigate CSRF attacks alongside SameSite=Lax cookies.
 */
export function validateSameOrigin(request: Request): NextResponse | null {
  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) {
    return NextResponse.json(
      { error: "Solicitud no válida." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return null;
    } catch {
      // Malformed origin header falls through to 403
    }
    return NextResponse.json(
      { error: "Origen de solicitud no autorizado." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      const refererHost = new URL(referer).host;
      if (refererHost === host) return null;
    } catch {
      // Malformed referer falls through to 403
    }
  }

  return NextResponse.json(
    { error: "Origen de solicitud no verificado." },
    { status: 403, headers: { "Cache-Control": "no-store" } }
  );
}
