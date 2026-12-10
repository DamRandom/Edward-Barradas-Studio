import { NextResponse } from "next/server";
import { z } from "zod";
import { validateSameOrigin } from "@/app/lib/admin/csrf";
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  recordFailedLogin,
} from "@/app/lib/admin/rate-limit";
import {
  createSignedSessionToken,
  isAdminAuthConfigured,
  setSessionCookie,
  verifyAdminCredentials,
} from "@/app/lib/admin/session";

const loginSchema = z.object({
  username: z.string().trim().min(1).max(128),
  password: z.string().min(1).max(256),
});

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const csrfError = validateSameOrigin(request);
  if (csrfError) return csrfError;

  if (!isAdminAuthConfigured()) {
    return NextResponse.json(
      { error: "Servicio de autenticación no configurado." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const rateLimit = checkLoginRateLimit(request);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        error:
          "Demasiados intentos fallidos. Intenta nuevamente en unos minutos.",
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(rateLimit.retryAfterSeconds),
        },
      }
    );
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Credenciales inválidas." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const { username, password } = parsed.data;
  const result = verifyAdminCredentials(username, password);

  if (!result.valid) {
    recordFailedLogin(request);
    return NextResponse.json(
      { error: "Credenciales inválidas." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  clearLoginRateLimit(request);

  // Mint a brand-new signed token with fresh jti (prevents session fixation)
  const { token, session } = createSignedSessionToken();

  const response = NextResponse.json(
    {
      ok: true,
      username: session.username,
      expiresAt: session.expiresAt,
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );

  setSessionCookie(response, token);
  return response;
}
