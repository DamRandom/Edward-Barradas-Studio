import { NextResponse } from "next/server";
import {
  cleanupUnreferencedAssets,
  sanityImageAssetExists,
} from "@/app/lib/admin/assets";
import {
  buildImageFieldValue,
  deleteCollectionSchema,
  getAdminCollection,
  SANITY_DOC_ID_SCHEMA,
  updateCollectionSchema,
} from "@/app/lib/admin/collections";
import { validateSameOrigin } from "@/app/lib/admin/csrf";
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

export async function GET(_request: Request, context: RouteContext) {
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
      { error: "Identificador de colección inválido." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const collection = await getAdminCollection(parsedId.data);
    if (!collection) {
      return NextResponse.json(
        { error: "Colección no encontrada." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { collection },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("Admin get collection error:", err instanceof Error ? err.message : "Unknown error");
    return NextResponse.json(
      { error: "No fue posible cargar la colección." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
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
      { error: "Identificador de colección inválido." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const body: unknown = await request.json().catch(() => null);
    const parsed = updateCollectionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Datos de actualización inválidos." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const existing = await getAdminCollection(parsedId.data);
    if (!existing) {
      return NextResponse.json(
        { error: "Colección no encontrada." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const { _rev, name, publishedAt, coverAssetId } = parsed.data;
    const oldCoverAssetId = existing.coverImage?.asset?._ref;

    const patchFields: Record<string, unknown> = {};
    if (name !== undefined) patchFields.name = name;
    if (publishedAt !== undefined) patchFields.publishedAt = publishedAt;
    if (coverAssetId !== undefined) {
      const assetExists = await sanityImageAssetExists(coverAssetId);
      if (!assetExists) {
        return NextResponse.json(
          { error: "La nueva imagen de portada no existe en Sanity." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      patchFields.coverImage = buildImageFieldValue(coverAssetId);
    }

    const writeClient = getSanityWriteClient();
    await writeClient
      .patch(parsedId.data)
      .ifRevisionId(_rev)
      .set(patchFields)
      .commit();

    revalidateSanityContent("collection");

    // Clean up replaced cover asset strictly AFTER the document mutation succeeds
    const assetCleanup =
      coverAssetId && oldCoverAssetId && oldCoverAssetId !== coverAssetId
        ? await cleanupUnreferencedAssets([oldCoverAssetId])
        : { checked: [], deleted: [], preserved: [], failed: [] };

    const updated = await getAdminCollection(parsedId.data);
    return NextResponse.json(
      { ok: true, collection: updated, assetCleanup },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    if (isRevisionConflictError(err)) {
      return NextResponse.json(
        {
          error:
            "Conflicto de revisión: la colección fue modificada en otra sesión. Recarga los datos antes de guardar.",
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
    console.error("Admin update collection error:", err instanceof Error ? err.message : "Unknown error");
    return NextResponse.json(
      { error: "No fue posible actualizar la colección." },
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
      { error: "Identificador de colección inválido." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const body: unknown = await request.json().catch(() => null);
    const parsed = deleteCollectionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Falta la revisión del documento (_rev)." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const existing = await getAdminCollection(parsedId.data);
    if (!existing) {
      return NextResponse.json(
        { error: "Colección no encontrada." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const affectedAssetIds: Array<string | undefined> = [
      existing.coverImage?.asset?._ref,
      ...existing.photos.map((p) => p.image?.asset?._ref),
    ];

    // Atomic transaction: verify _rev via ifRevisionId before deleting published document
    const writeClient = getSanityWriteClient();
    const tx = writeClient
      .transaction()
      .patch(parsedId.data, (p) => p.ifRevisionId(parsed.data._rev).set({}))
      .delete(parsedId.data);

    if (existing.hasDraft) {
      tx.delete(`drafts.${parsedId.data}`);
    }

    await tx.commit();

    revalidateSanityContent("collection");

    // Clean up unreferenced assets strictly AFTER document deletion succeeds
    const assetCleanup = await cleanupUnreferencedAssets(affectedAssetIds);

    return NextResponse.json(
      { ok: true, deletedId: parsedId.data, assetCleanup },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    if (isRevisionConflictError(err)) {
      return NextResponse.json(
        {
          error:
            "Conflicto de revisión: la colección cambió antes de eliminarla. Recarga los datos e intenta nuevamente.",
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
    console.error("Admin delete collection error:", err instanceof Error ? err.message : "Unknown error");
    return NextResponse.json(
      { error: "No fue posible eliminar la colección." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
