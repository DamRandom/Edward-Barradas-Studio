import { del } from "@vercel/blob";
import { NextResponse } from "next/server";
import { validateSameOrigin } from "@/app/lib/admin/csrf";
import { requireAdminApiSession } from "@/app/lib/admin/session";
import {
  cleanupStaleTempBlobs,
  cleanupUploadSchema,
  isBlobStagingConfigured,
  verifyUploadTicket,
} from "@/app/lib/admin/uploads";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const csrfError = validateSameOrigin(request);
  if (csrfError) return csrfError;

  const auth = await requireAdminApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  if (!isBlobStagingConfigured()) {
    return NextResponse.json(
      { error: "BLOB_READ_WRITE_TOKEN no está configurado." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const body: unknown = await request.json().catch(() => undefined);
    const parsed = cleanupUploadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Solicitud de limpieza inválida." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    // Optional targeted cleanup when the admin cancels a specific upload
    if (parsed.data?.uploadTicket) {
      const ticket = verifyUploadTicket(
        parsed.data.uploadTicket,
        auth.session.username
      );
      if (!ticket) {
        return NextResponse.json(
          { error: "Ticket de carga inválido o no autorizado." },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }

      await del(ticket.pathname).catch(() => {});
      return NextResponse.json(
        { ok: true, deletedPathname: ticket.pathname },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    // Sweep stale abandoned temporary blobs older than 1 hour
    const sweep = await cleanupStaleTempBlobs();
    return NextResponse.json(
      { ok: true, sweep },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("Admin upload cleanup error:", err instanceof Error ? err.message : "Unknown error");
    return NextResponse.json(
      { error: "No fue posible limpiar los archivos temporales." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
