import { NextResponse } from "next/server";
import {
  cleanupUnreferencedAssets,
  sanityImageAssetExists,
} from "@/app/lib/admin/assets";
import {
  buildImageFieldValue,
  deleteCollectionPhotoSchema,
  getAdminCollection,
  PHOTO_KEY_SCHEMA,
  SANITY_DOC_ID_SCHEMA,
  updateCollectionPhotoSchema,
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
  params: Promise<{ id: string; key: string }>;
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

  const { id, key } = await context.params;
  const parsedId = SANITY_DOC_ID_SCHEMA.safeParse(id);
  const parsedKey = PHOTO_KEY_SCHEMA.safeParse(key);
  if (!parsedId.success || !parsedKey.success) {
    return NextResponse.json(
      { error: "Identificador de colección o fotografía inválido." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const body: unknown = await request.json().catch(() => null);
    const parsed = updateCollectionPhotoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Datos de fotografía inválidos." },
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

    const targetPhoto = existing.photos.find((p) => p._key === parsedKey.data);
    if (!targetPhoto) {
      return NextResponse.json(
        { error: "Fotografía no encontrada en esta colección." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const { _rev, date, tags, assetId } = parsed.data;
    const oldAssetId = targetPhoto.image?.asset?._ref;
    const baseSelector = `photos[_key=="${parsedKey.data}"]`;

    const setFields: Record<string, unknown> = {};
    const unsetFields: string[] = [];

    if (date !== undefined) {
      if (date === "") {
        unsetFields.push(`${baseSelector}.date`);
      } else {
        setFields[`${baseSelector}.date`] = date;
      }
    }

    if (tags !== undefined) {
      setFields[`${baseSelector}.tags`] = tags;
    }

    if (assetId !== undefined) {
      const assetExists = await sanityImageAssetExists(assetId);
      if (!assetExists) {
        return NextResponse.json(
          { error: "El asset seleccionado no existe en Sanity." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      setFields[`${baseSelector}.image`] = buildImageFieldValue(assetId);
    }

    const writeClient = getSanityWriteClient();
    let patch = writeClient.patch(parsedId.data).ifRevisionId(_rev);
    if (Object.keys(setFields).length > 0) {
      patch = patch.set(setFields);
    }
    if (unsetFields.length > 0) {
      patch = patch.unset(unsetFields);
    }

    await patch.commit();

    revalidateSanityContent("collection");

    // Clean up replaced asset strictly AFTER the document mutation succeeds
    const assetCleanup =
      assetId && oldAssetId && oldAssetId !== assetId
        ? await cleanupUnreferencedAssets([oldAssetId])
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
    console.error("Admin update collection photo error:", err instanceof Error ? err.message : "Unknown error");
    return NextResponse.json(
      { error: "No fue posible actualizar la fotografía." },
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

  const { id, key } = await context.params;
  const parsedId = SANITY_DOC_ID_SCHEMA.safeParse(id);
  const parsedKey = PHOTO_KEY_SCHEMA.safeParse(key);
  if (!parsedId.success || !parsedKey.success) {
    return NextResponse.json(
      { error: "Identificador de colección o fotografía inválido." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const body: unknown = await request.json().catch(() => null);
    const parsed = deleteCollectionPhotoSchema.safeParse(body);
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

    const targetPhoto = existing.photos.find((p) => p._key === parsedKey.data);
    if (!targetPhoto) {
      return NextResponse.json(
        { error: "Fotografía no encontrada en esta colección." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const removedAssetId = targetPhoto.image?.asset?._ref;
    const writeClient = getSanityWriteClient();
    await writeClient
      .patch(parsedId.data)
      .ifRevisionId(parsed.data._rev)
      .unset([`photos[_key=="${parsedKey.data}"]`])
      .commit();

    revalidateSanityContent("collection");

    // Clean up removed photo asset strictly AFTER the document mutation succeeds
    const assetCleanup = await cleanupUnreferencedAssets([removedAssetId]);

    const updated = await getAdminCollection(parsedId.data);
    return NextResponse.json(
      { ok: true, removedKey: parsedKey.data, collection: updated, assetCleanup },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    if (isRevisionConflictError(err)) {
      return NextResponse.json(
        {
          error:
            "Conflicto de revisión: la colección cambió antes de eliminar la foto. Recarga los datos e intenta nuevamente.",
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
    console.error("Admin delete collection photo error:", err instanceof Error ? err.message : "Unknown error");
    return NextResponse.json(
      { error: "No fue posible quitar la fotografía." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
