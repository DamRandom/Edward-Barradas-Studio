import { NextResponse } from "next/server";
import { validateSameOrigin } from "@/app/lib/admin/csrf";
import { requireAdminApiSession } from "@/app/lib/admin/session";
import {
  cleanupStaleTempBlobs,
  createUploadTicket,
  initUploadSchema,
  isBlobStagingConfigured,
} from "@/app/lib/admin/uploads";
import { isSanityWriteConfigured } from "@/sanity/lib/writeClient";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const csrfError = validateSameOrigin(request);
  if (csrfError) return csrfError;

  const auth = await requireAdminApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  if (!isBlobStagingConfigured() || !isSanityWriteConfigured()) {
    return NextResponse.json(
      {
        error:
          "El almacenamiento temporal privado (BLOB_READ_WRITE_TOKEN) o Sanity write client no está configurado.",
      },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const body: unknown = await request.json().catch(() => null);
    const parsed = initUploadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Metadatos de archivo inválidos." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { uploadId, pathname, uploadTicket } = createUploadTicket({
      username: auth.session.username,
      filename: parsed.data.filename,
      size: parsed.data.size,
    });

    // Best-effort background cleanup of stale abandoned temporary blobs (>1h)
    void cleanupStaleTempBlobs().catch(() => {});

    return NextResponse.json(
      { ok: true, uploadId, pathname, uploadTicket },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("Admin upload init error:", err instanceof Error ? err.message : "Unknown error");
    return NextResponse.json(
      { error: "No fue posible inicializar la carga." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
