import { NextResponse } from "next/server";
import { requireAdminApiSession } from "@/app/lib/admin/session";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function GET() {
  const auth = await requireAdminApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  return NextResponse.json(
    {
      authenticated: true,
      username: auth.session.username,
      issuedAt: auth.session.issuedAt,
      expiresAt: auth.session.expiresAt,
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
