import { NextResponse } from "next/server";
import {
  getAdminCollection,
  reorderCollectionPhotosSchema,
  SANITY_DOC_ID_SCHEMA,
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

interface RawSanityPhotoItem {
  _key: string;
  [key: string]: unknown;
}

export async function PUT(request: Request, context: RouteContext) {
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
    const parsed = reorderCollectionPhotosSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Orden de fotografías inválido." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { _rev, orderedKeys } = parsed.data;
    const writeClient = getSanityWriteClient();

    // Fetch raw stored photos array so all fields (hotspot, crop, date, tags, _key) are preserved verbatim
    const rawDoc = await writeClient.fetch<{
      _id: string;
      _rev: string;
      photos?: RawSanityPhotoItem[];
    } | null>(
      `*[_type == "collection" && _id == $id][0]{ _id, _rev, photos }`,
      { id: parsedId.data }
    );

    if (!rawDoc) {
      return NextResponse.json(
        { error: "Colección no encontrada." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const currentPhotos = rawDoc.photos ?? [];
    const uniqueRequestedKeys = new Set(orderedKeys);

    // Validate exact permutation of existing _key values (no drops, no duplicates, no foreign keys)
    if (
      orderedKeys.length !== currentPhotos.length ||
      uniqueRequestedKeys.size !== currentPhotos.length
    ) {
      return NextResponse.json(
        {
          error:
            "La lista de orden debe contener exactamente las mismas fotografías actuales sin duplicados.",
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const photoByKey = new Map<string, RawSanityPhotoItem>();
    for (const item of currentPhotos) {
      if (item._key) {
        photoByKey.set(item._key, item);
      }
    }

    const reorderedPhotos: RawSanityPhotoItem[] = [];
    for (const key of orderedKeys) {
      const match = photoByKey.get(key);
      if (!match) {
        return NextResponse.json(
          { error: `La clave de fotografía "${key}" no pertenece a esta colección.` },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      reorderedPhotos.push(match);
    }

    await writeClient
      .patch(parsedId.data)
      .ifRevisionId(_rev)
      .set({ photos: reorderedPhotos })
      .commit();

    revalidateSanityContent("collection");

    const updated = await getAdminCollection(parsedId.data);
    return NextResponse.json(
      { ok: true, collection: updated },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    if (isRevisionConflictError(err)) {
      return NextResponse.json(
        {
          error:
            "Conflicto de revisión: la colección cambió antes de guardar el orden. Recarga los datos e intenta nuevamente.",
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
    console.error("Admin reorder collection photos error:", err instanceof Error ? err.message : "Unknown error");
    return NextResponse.json(
      { error: "No fue posible guardar el orden de las fotografías." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
