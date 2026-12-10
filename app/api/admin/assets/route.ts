import { NextResponse } from "next/server";
import { listExistingSanityAssets } from "@/app/lib/admin/assets";
import { requireAdminApiSession } from "@/app/lib/admin/session";
import { isSanityWriteConfigured } from "@/sanity/lib/writeClient";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const auth = await requireAdminApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  if (!isSanityWriteConfigured()) {
    return NextResponse.json(
      { error: "Sanity write client no configurado." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") ?? undefined;
    const rawLimit = Number(searchParams.get("limit") ?? "60");
    const limit = Number.isFinite(rawLimit) ? rawLimit : 60;

    const assets = await listExistingSanityAssets({ search, limit });
    return NextResponse.json(
      { assets },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("Admin assets list error:", err instanceof Error ? err.message : "Unknown error");
    return NextResponse.json(
      { error: "No fue posible obtener los assets existentes." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
