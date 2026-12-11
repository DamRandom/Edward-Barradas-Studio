import { NextResponse } from "next/server";
import { validateSameOrigin } from "@/app/lib/admin/csrf";
import {
  getAdminInstagramPost,
  getAdminInstagramSlotsState,
  swapInstagramOrderSchema,
} from "@/app/lib/admin/instagram";
import { revalidateSanityContent } from "@/app/lib/admin/revalidate";
import { requireAdminApiSession } from "@/app/lib/admin/session";
import {
  getSanityWriteClient,
  isRevisionConflictError,
  isSanityWriteConfigured,
} from "@/sanity/lib/writeClient";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

/**
 * Reorders two Instagram posts by atomically swapping their `publishedAt`
 * timestamps (the public query sorts by `publishedAt desc`).
 */
export async function PUT(request: Request) {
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
    const parsed = swapInstagramOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Solicitud de reordenamiento inválida." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { first, second } = parsed.data;
    if (first.id === second.id) {
      return NextResponse.json(
        { error: "Los elementos a intercambiar deben ser distintos." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const [docA, docB] = await Promise.all([
      getAdminInstagramPost(first.id),
      getAdminInstagramPost(second.id),
    ]);

    if (!docA || !docB) {
      return NextResponse.json(
        { error: "Una de las publicaciones no fue encontrada." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const timeA = docA.publishedAt ?? docA._createdAt;
    const timeB = docB.publishedAt ?? docB._createdAt;

    // Guarantee distinct timestamps if both happened to be equal
    let nextTimeA = timeB;
    let nextTimeB = timeA;
    if (timeA === timeB) {
      const baseMs = new Date(timeA).getTime();
      nextTimeA = new Date(baseMs - 1000).toISOString();
      nextTimeB = new Date(baseMs + 1000).toISOString();
    }

    const writeClient = getSanityWriteClient();
    await writeClient
      .transaction()
      .patch(first.id, (p) =>
        p.ifRevisionId(first._rev).set({ publishedAt: nextTimeA })
      )
      .patch(second.id, (p) =>
        p.ifRevisionId(second._rev).set({ publishedAt: nextTimeB })
      )
      .commit();

    revalidateSanityContent("instagramPost");

    const { posts, integrity } = await getAdminInstagramSlotsState();
    return NextResponse.json(
      { ok: true, posts, integrity },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    if (isRevisionConflictError(err)) {
      return NextResponse.json(
        {
          error:
            "Conflicto de revisión al reordenar. Recarga las publicaciones e intenta nuevamente.",
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
    console.error("Admin reorder instagram posts error:", err instanceof Error ? err.message : "Unknown error");
    return NextResponse.json(
      { error: "No fue posible reordenar las publicaciones." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
