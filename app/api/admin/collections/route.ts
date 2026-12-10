import { NextResponse } from "next/server";
import { sanityImageAssetExists } from "@/app/lib/admin/assets";
import {
  buildImageFieldValue,
  createCollectionSchema,
  getAdminCollection,
  listAdminCollections,
} from "@/app/lib/admin/collections";
import { validateSameOrigin } from "@/app/lib/admin/csrf";
import { revalidateSanityContent } from "@/app/lib/admin/revalidate";
import { requireAdminApiSession } from "@/app/lib/admin/session";
import {
  getSanityWriteClient,
  isSanityWriteConfigured,
} from "@/sanity/lib/writeClient";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function GET() {
  const auth = await requireAdminApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  if (!isSanityWriteConfigured()) {
    return NextResponse.json(
      { error: "Sanity write client no configurado." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const collections = await listAdminCollections();
    return NextResponse.json(
      { collections },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("Admin collections list error:", err instanceof Error ? err.message : "Unknown error");
    return NextResponse.json(
      { error: "No fue posible cargar las colecciones." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: Request) {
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

  try {
    const body: unknown = await request.json().catch(() => null);
    const parsed = createCollectionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Datos de colección inválidos." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { name, coverAssetId, publishedAt } = parsed.data;
    const assetExists = await sanityImageAssetExists(coverAssetId);
    if (!assetExists) {
      return NextResponse.json(
        { error: "La imagen de portada seleccionada no existe en Sanity." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const writeClient = getSanityWriteClient();
    const created = await writeClient.create({
      _type: "collection",
      name,
      coverImage: buildImageFieldValue(coverAssetId),
      photos: [],
      publishedAt: publishedAt ?? new Date().toISOString(),
    });

    revalidateSanityContent("collection");

    const collection = await getAdminCollection(created._id);
    return NextResponse.json(
      { ok: true, collection },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("Admin create collection error:", err instanceof Error ? err.message : "Unknown error");
    return NextResponse.json(
      { error: "No fue posible crear la colección." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
