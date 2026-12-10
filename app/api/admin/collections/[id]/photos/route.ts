import { NextResponse } from "next/server";
import { sanityImageAssetExists } from "@/app/lib/admin/assets";
import {
  addCollectionPhotoSchema,
  buildImageFieldValue,
  generatePhotoKey,
  getAdminCollection,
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

export async function POST(request: Request, context: RouteContext) {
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
    const parsed = addCollectionPhotoSchema.safeParse(body);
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

    const { _rev, assetId, date, tags } = parsed.data;
    const assetExists = await sanityImageAssetExists(assetId);
    if (!assetExists) {
      return NextResponse.json(
        { error: "El asset seleccionado no existe en Sanity." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const newKey = generatePhotoKey();
    const photoItem = {
      _key: newKey,
      image: buildImageFieldValue(assetId),
      date: date ?? new Date().toISOString().substring(0, 10),
      tags: tags ?? [],
    };

    const writeClient = getSanityWriteClient();
    await writeClient
      .patch(parsedId.data)
      .ifRevisionId(_rev)
      .setIfMissing({ photos: [] })
      .append("photos", [photoItem])
      .commit();

    revalidateSanityContent("collection");

    const updated = await getAdminCollection(parsedId.data);
    return NextResponse.json(
      { ok: true, photoKey: newKey, collection: updated },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    if (isRevisionConflictError(err)) {
      return NextResponse.json(
        {
          error:
            "Conflicto de revisión: la colección fue modificada en otra sesión. Recarga los datos antes de agregar la foto.",
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
    console.error("Admin add collection photo error:", err instanceof Error ? err.message : "Unknown error");
    return NextResponse.json(
      { error: "No fue posible agregar la fotografía." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
