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
  deleteInstagramPostSchema,
  getAdminInstagramPost,
  updateInstagramPostSchema,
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
      { error: "Identificador de publicación inválido." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const body: unknown = await request.json().catch(() => null);
    const parsed = updateInstagramPostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Datos de actualización inválidos." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const existing = await getAdminInstagramPost(parsedId.data);
    if (!existing) {
      return NextResponse.json(
        { error: "Publicación no encontrada." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const { _rev, title, imageAssetId, url, publishedAt, isActive } = parsed.data;
    const oldAssetId = existing.image?.asset?._ref;
    const patchFields: Record<string, unknown> = {};

    if (title !== undefined) patchFields.title = title;
    if (url !== undefined) patchFields.url = url;
    if (publishedAt !== undefined) patchFields.publishedAt = publishedAt;
    if (isActive !== undefined) patchFields.isActive = isActive;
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
            "Conflicto de revisión: la publicación fue modificada en otra sesión. Recarga los datos antes de guardar.",
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
    console.error("Admin update instagram post error:", err instanceof Error ? err.message : "Unknown error");
    return NextResponse.json(
      { error: "No fue posible actualizar la publicación." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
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
      { error: "Identificador de publicación inválido." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const body: unknown = await request.json().catch(() => null);
    const parsed = deleteInstagramPostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Falta la revisión del documento (_rev)." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const existing = await getAdminInstagramPost(parsedId.data);
    if (!existing) {
      return NextResponse.json(
        { error: "Publicación no encontrada." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const oldAssetId = existing.image?.asset?._ref;
    const writeClient = getSanityWriteClient();
    const tx = writeClient
      .transaction()
      .patch(parsedId.data, (p) => p.ifRevisionId(parsed.data._rev).set({}))
      .delete(parsedId.data);

    if (existing.hasDraft) {
      tx.delete(`drafts.${parsedId.data}`);
    }

    await tx.commit();

    revalidateSanityContent("instagramPost");

    const assetCleanup = await cleanupUnreferencedAssets([oldAssetId]);
    return NextResponse.json(
      { ok: true, deletedId: parsedId.data, assetCleanup },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    if (isRevisionConflictError(err)) {
      return NextResponse.json(
        {
          error:
            "Conflicto de revisión: la publicación cambió antes de eliminarla. Recarga los datos.",
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
    console.error("Admin delete instagram post error:", err instanceof Error ? err.message : "Unknown error");
    return NextResponse.json(
      { error: "No fue posible eliminar la publicación." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
