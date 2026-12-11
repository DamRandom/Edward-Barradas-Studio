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

  const isProduction = process.env.NODE_ENV === "production";

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      const parsed = new URL(origin);
      const protocolOk = !isProduction || parsed.protocol === "https:";
      if (parsed.host === host && protocolOk) return null;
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
      const parsed = new URL(referer);
      const protocolOk = !isProduction || parsed.protocol === "https:";
      if (parsed.host === host && protocolOk) return null;
    } catch {
      // Malformed referer falls through to 403
    }
  }

  return NextResponse.json(
    { error: "Origen de solicitud no verificado." },
    { status: 403, headers: { "Cache-Control": "no-store" } }
  );
}
