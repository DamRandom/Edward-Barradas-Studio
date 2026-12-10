import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { validateSameOrigin } from "@/app/lib/admin/csrf";
import { requireAdminApiSession } from "@/app/lib/admin/session";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  isBlobStagingConfigured,
  MAX_UPLOAD_BYTES,
  TEMP_UPLOAD_PREFIX,
  verifyUploadTicket,
} from "@/app/lib/admin/uploads";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (!isBlobStagingConfigured()) {
    return NextResponse.json(
      { error: "BLOB_READ_WRITE_TOKEN no está configurado." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const body = (await request.json().catch(() => null)) as HandleUploadBody | null;
  if (!body || typeof body !== "object" || !("type" in body)) {
    return NextResponse.json(
      { error: "Solicitud de token inválida." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  // For browser client-token generation, independently enforce CSRF and admin session
  let authenticatedUsername: string | null = null;
  if (body.type === "blob.generate-client-token") {
    const csrfError = validateSameOrigin(request);
    if (csrfError) return csrfError;

    const auth = await requireAdminApiSession();
    if (auth.errorResponse) return auth.errorResponse;
    authenticatedUsername = auth.session.username;
  }

  try {
    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        if (!authenticatedUsername) {
          throw new Error("No autorizado.");
        }

        if (!pathname.startsWith(TEMP_UPLOAD_PREFIX) || pathname.includes("..")) {
          throw new Error("Ruta temporal no permitida.");
        }

        let ticketStr: string | null = null;
        if (clientPayload) {
          try {
            const parsedPayload = JSON.parse(clientPayload) as {
              uploadTicket?: unknown;
            };
            if (typeof parsedPayload.uploadTicket === "string") {
              ticketStr = parsedPayload.uploadTicket;
            }
          } catch {
            // Handled below
          }
        }

        if (!ticketStr) {
          throw new Error("Falta el ticket firmado de carga.");
        }

        const verified = verifyUploadTicket(ticketStr, authenticatedUsername);
        if (!verified || verified.pathname !== pathname) {
          throw new Error("Ticket de carga inválido o no autorizado.");
        }

        return {
          allowedContentTypes: [...ALLOWED_IMAGE_MIME_TYPES],
          maximumSizeInBytes: MAX_UPLOAD_BYTES,
          addRandomSuffix: false,
          allowOverwrite: false,
          validUntil: Date.now() + 15 * 60 * 1000, // 15-minute client token lifetime
          ttlDays: 1, // Native Vercel Blob TTL safety net for abandoned temporary files
          tokenPayload: JSON.stringify({
            uploadId: verified.uploadId,
            sub: verified.sub,
          }),
        };
      },
    });

    return NextResponse.json(jsonResponse, {
      status: 200,
      headers: NO_STORE_HEADERS,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "No fue posible autorizar la carga.";
    const status = message.includes("autorizado") ? 401 : 400;
    return NextResponse.json(
      { error: message },
      { status, headers: NO_STORE_HEADERS }
    );
  }
}
