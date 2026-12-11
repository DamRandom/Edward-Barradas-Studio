import { NextResponse } from "next/server";
import {
  cleanupUnreferencedAssets,
  sanityImageAssetExists,
} from "@/app/lib/admin/assets";
import {
  buildImageFieldValue,
  SANITY_DOC_ID_SCHEMA,
} from "@/app/lib/admin/collections";
import { validateSameOrigin } from "@/app/lib/admin/csrf";
import {
  getAdminInstagramPost,
  PERMANENT_INSTAGRAM_SLOTS,
  replaceInstagramSlotSchema,
} from "@/app/lib/admin/instagram";
import { revalidateSanityContent } from "@/app/lib/admin/revalidate";
import { requireAdminApiSession } from "@/app/lib/admin/session";
import {
  getSanityWriteClient,
  isRevisionConflictError,
  isSanityWriteConfigured,
} from "@/sanity/lib/writeClient";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * Replaces the content of one of the 8 permanent Instagram slots while
 * preserving the same Sanity document ID and enforcing `_rev` concurrency.
 * Hiding/deactivating slots (`isActive`) is explicitly rejected.
 */
export async function PATCH(request: Request, context: RouteContext) {
  const csrfError = validateSameOrigin(request);
  if (csrfError) return csrfError;

  const auth = await requireAdminApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  if (!isSanityWriteConfigured()) {
    return NextResponse.json(
      { error: "Sanity write client no configurado." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const { id } = await context.params;
  const parsedId = SANITY_DOC_ID_SCHEMA.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json(
      { error: "Identificador de espacio inválido." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const body: unknown = await request.json().catch(() => null);

    if (body && typeof body === "object" && "isActive" in body) {
      return NextResponse.json(
        {
          error:
            "No se permite ocultar ni desactivar espacios del Diario de Instagram.",
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const parsed = replaceInstagramSlotSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ??
            "Datos de sustitución inválidos.",
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const existing = await getAdminInstagramPost(parsedId.data);
    if (!existing) {
      return NextResponse.json(
        { error: "Espacio de Instagram no encontrado." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const { _rev, title, imageAssetId, url, publishedAt } = parsed.data;
    const oldAssetId = existing.image?.asset?._ref;
    const patchFields: Record<string, unknown> = {};

    if (title !== undefined) patchFields.title = title;
    if (url !== undefined) patchFields.url = url;
    if (publishedAt !== undefined) patchFields.publishedAt = publishedAt;
    if (imageAssetId !== undefined) {
      const exists = await sanityImageAssetExists(imageAssetId);
      if (!exists) {
        return NextResponse.json(
          { error: "La imagen seleccionada no existe en Sanity." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      patchFields.image = buildImageFieldValue(imageAssetId);
    }

    const writeClient = getSanityWriteClient();
    await writeClient
      .patch(parsedId.data)
      .ifRevisionId(_rev)
      .set(patchFields)
      .commit();

    revalidateSanityContent("instagramPost");

    const assetCleanup =
      imageAssetId && oldAssetId && oldAssetId !== imageAssetId
        ? await cleanupUnreferencedAssets([oldAssetId])
        : { checked: [], deleted: [], preserved: [], failed: [] };

    const updated = await getAdminInstagramPost(parsedId.data);
    return NextResponse.json(
      { ok: true, post: updated, assetCleanup },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    if (isRevisionConflictError(err)) {
      return NextResponse.json(
        {
          error:
            "Conflicto de revisión: este espacio fue modificado en otra sesión. Recarga los datos antes de guardar.",
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
    console.error(
      "Admin replace instagram slot error:",
      err instanceof Error ? err.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "No fue posible sustituir el espacio de Instagram." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * Deleting Instagram slots is permanently prohibited: the Diario de Instagram
 * must preserve exactly 8 permanent slots.
 */
export async function DELETE(request: Request) {
  const csrfError = validateSameOrigin(request);
  if (csrfError) return csrfError;

  const auth = await requireAdminApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  return NextResponse.json(
    {
      error: `El Diario de Instagram tiene exactamente ${PERMANENT_INSTAGRAM_SLOTS} espacios permanentes. No se permite eliminar publicaciones; utiliza la opción Sustituir.`,
    },
    {
      status: 405,
      headers: {
        ...NO_STORE_HEADERS,
        Allow: "PATCH",
      },
    }
  );
}
