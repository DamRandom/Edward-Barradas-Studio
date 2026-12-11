import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getStoredAdminCredentials,
  rotateAdminPassword,
} from "@/app/lib/admin/credentials";
import { validateSameOrigin } from "@/app/lib/admin/csrf";
import { hashPassword, verifyPassword } from "@/app/lib/admin/password";
import {
  checkPasswordChangeRateLimit,
  clearPasswordChangeRateLimit,
  recordFailedPasswordChange,
} from "@/app/lib/admin/rate-limit";
import {
  clearSessionCookie,
  requireAdminApiSession,
} from "@/app/lib/admin/session";
import { isRevisionConflictError } from "@/sanity/lib/writeClient";

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Ingresa tu contraseña actual.").max(256),
    newPassword: z
      .string()
      .min(12, "La nueva contraseña debe tener al menos 12 caracteres.")
      .max(256, "La nueva contraseña excede el límite permitido."),
    confirmPassword: z.string().min(1, "Confirma tu nueva contraseña.").max(256),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "La confirmación no coincide con la nueva contraseña.",
    path: ["confirmPassword"],
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: "La nueva contraseña debe ser diferente a la actual.",
    path: ["newPassword"],
  });

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const csrfError = validateSameOrigin(request);
  if (csrfError) return csrfError;

  const auth = await requireAdminApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const rateLimit = checkPasswordChangeRateLimit(request);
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
  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos inválidos." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const activeCreds = await getStoredAdminCredentials();
    if (
      !activeCreds ||
      activeCreds.username.toLowerCase() !== auth.session.username.toLowerCase()
    ) {
      return NextResponse.json(
        { error: "No autorizado." },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const { currentPassword, newPassword } = parsed.data;
    const isCurrentValid = await verifyPassword(
      currentPassword,
      activeCreds.passwordHash
    );
    if (!isCurrentValid) {
      recordFailedPasswordChange(request);
      return NextResponse.json(
        { error: "No fue posible verificar la contraseña actual." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const reusesCurrent = await verifyPassword(
      newPassword,
      activeCreds.passwordHash
    );
    if (reusesCurrent) {
      return NextResponse.json(
        { error: "La nueva contraseña debe ser diferente a la actual." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const newPasswordHash = await hashPassword(newPassword);
    await rotateAdminPassword({
      currentRev: activeCreds._rev,
      currentSessionVersion: activeCreds.sessionVersion,
      newPasswordHash,
    });

    clearPasswordChangeRateLimit(request);

    // Invalidate ALL sessions, including the current browser session,
    // requiring reauthentication with the new password.
    const response = NextResponse.json(
      {
        ok: true,
        requiresReauth: true,
        message:
          "Contraseña actualizada. Todas las sesiones fueron cerradas; inicia sesión con tu nueva contraseña.",
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
    clearSessionCookie(response);
    return response;
  } catch (err) {
    if (isRevisionConflictError(err)) {
      return NextResponse.json(
        {
          error:
            "Las credenciales fueron modificadas simultáneamente. Recarga e intenta nuevamente.",
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
    console.error("Admin password change error:", err instanceof Error ? err.message : "Unknown error");
    return NextResponse.json(
      { error: "No fue posible actualizar la contraseña." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
