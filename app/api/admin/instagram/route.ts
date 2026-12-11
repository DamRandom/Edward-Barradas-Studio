import { NextResponse } from "next/server";
import { sanityImageAssetExists } from "@/app/lib/admin/assets";
import { buildImageFieldValue } from "@/app/lib/admin/collections";
import { validateSameOrigin } from "@/app/lib/admin/csrf";
import {
  createInstagramPostSchema,
  getAdminInstagramPost,
  listAdminInstagramPosts,
} from "@/app/lib/admin/instagram";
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
    const posts = await listAdminInstagramPosts();
    return NextResponse.json(
      { posts },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("Admin list instagram posts error:", err instanceof Error ? err.message : "Unknown error");
    return NextResponse.json(
      { error: "No fue posible cargar las publicaciones de Instagram." },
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
    const parsed = createInstagramPostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Datos de publicación inválidos." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { title, imageAssetId, url, publishedAt, isActive } = parsed.data;
    const exists = await sanityImageAssetExists(imageAssetId);
    if (!exists) {
      return NextResponse.json(
        { error: "La imagen seleccionada no existe en Sanity." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const writeClient = getSanityWriteClient();
    const created = await writeClient.create({
      _type: "instagramPost",
      title,
      image: buildImageFieldValue(imageAssetId),
      url,
      publishedAt: publishedAt ?? new Date().toISOString(),
      isActive: isActive ?? true,
    });

    revalidateSanityContent("instagramPost");

    const post = await getAdminInstagramPost(created._id);
    return NextResponse.json(
      { ok: true, post },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("Admin create instagram post error:", err instanceof Error ? err.message : "Unknown error");
    return NextResponse.json(
      { error: "No fue posible crear la publicación de Instagram." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
