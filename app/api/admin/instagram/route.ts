import { NextResponse } from "next/server";
import { validateSameOrigin } from "@/app/lib/admin/csrf";
import {
  getAdminInstagramSlotsState,
  PERMANENT_INSTAGRAM_SLOTS,
} from "@/app/lib/admin/instagram";
import { requireAdminApiSession } from "@/app/lib/admin/session";
import { isSanityWriteConfigured } from "@/sanity/lib/writeClient";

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
    const { posts, integrity } = await getAdminInstagramSlotsState();
    return NextResponse.json(
      { posts, integrity },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error(
      "Admin list instagram posts error:",
      err instanceof Error ? err.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "No fue posible cargar los espacios del Diario de Instagram." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * Creating new Instagram posts is permanently prohibited: the Diario de
 * Instagram consists of exactly 8 permanent slots that may only be replaced
 * or reordered.
 */
export async function POST(request: Request) {
  const csrfError = validateSameOrigin(request);
  if (csrfError) return csrfError;

  const auth = await requireAdminApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  return NextResponse.json(
    {
      error: `El Diario de Instagram tiene exactamente ${PERMANENT_INSTAGRAM_SLOTS} espacios permanentes. No se permite crear publicaciones nuevas; sustituye uno de los espacios existentes.`,
    },
    {
      status: 405,
      headers: {
        ...NO_STORE_HEADERS,
        Allow: "GET",
      },
    }
  );
}
