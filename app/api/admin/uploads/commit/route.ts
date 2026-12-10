import { NextResponse } from "next/server";
import { validateSameOrigin } from "@/app/lib/admin/csrf";
import { requireAdminApiSession } from "@/app/lib/admin/session";
import {
  commitUploadSchema,
  isBlobStagingConfigured,
  streamPrivateBlobToSanity,
  UploadError,
  verifyUploadTicket,
} from "@/app/lib/admin/uploads";
import { isSanityWriteConfigured } from "@/sanity/lib/writeClient";

export const maxDuration = 60;

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const csrfError = validateSameOrigin(request);
  if (csrfError) return csrfError;

  const auth = await requireAdminApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  if (!isBlobStagingConfigured() || !isSanityWriteConfigured()) {
    return NextResponse.json(
      { error: "Almacenamiento temporal o Sanity write client no configurado." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const body: unknown = await request.json().catch(() => null);
    const parsed = commitUploadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Solicitud inválida." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const ticket = verifyUploadTicket(
      parsed.data.uploadTicket,
      auth.session.username
    );
    if (!ticket) {
      return NextResponse.json(
        { error: "Ticket de carga inválido, expirado o no autorizado." },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const { asset, tempCleanup } = await streamPrivateBlobToSanity(ticket);

    return NextResponse.json(
      { ok: true, asset, tempCleanup },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    if (err instanceof UploadError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.status, headers: NO_STORE_HEADERS }
      );
    }
    console.error("Admin upload commit error:", err instanceof Error ? err.message : "Unknown error");
    return NextResponse.json(
      { error: "No fue posible transferir la imagen a Sanity." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
