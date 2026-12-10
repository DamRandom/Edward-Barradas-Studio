import { NextResponse } from "next/server";
import { validateSameOrigin } from "@/app/lib/admin/csrf";
import { clearSessionCookie } from "@/app/lib/admin/session";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const csrfError = validateSameOrigin(request);
  if (csrfError) return csrfError;

  const response = NextResponse.json(
    { ok: true },
    { status: 200, headers: NO_STORE_HEADERS }
  );
  clearSessionCookie(response);
  return response;
}
