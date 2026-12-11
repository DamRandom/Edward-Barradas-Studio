import { NextResponse } from "next/server";
import {
  cleanupUnreferencedAssets,
  sanityImageAssetExists,
} from "@/app/lib/admin/assets";
import { buildImageFieldValue } from "@/app/lib/admin/collections";
import { validateSameOrigin } from "@/app/lib/admin/csrf";
import { revalidateSanityContent } from "@/app/lib/admin/revalidate";
import { requireAdminApiSession } from "@/app/lib/admin/session";
import {
  getAdminSiteSettings,
  SITE_SETTINGS_DOC_ID,
  updateSiteSettingsSchema,
} from "@/app/lib/admin/site-settings";
import {
  getSanityWriteClient,
  isRevisionConflictError,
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
    const settings = await getAdminSiteSettings();
    return NextResponse.json(
      { settings },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("Admin get site settings error:", err instanceof Error ? err.message : "Unknown error");
    return NextResponse.json(
      { error: "No fue posible cargar la configuración del sitio." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PATCH(request: Request) {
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
    const parsed = updateSiteSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Datos inválidos." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const current = await getAdminSiteSettings();
    const { _rev, heroAssetId, aboutPortraitAssetId, aboutBackgroundAssetId } =
      parsed.data;

    if (current.exists && !_rev) {
      return NextResponse.json(
        { error: "Falta la revisión del documento (_rev)." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const fieldMap: Array<{
      field: "heroImage" | "aboutPortrait" | "aboutBackground";
      nextAssetId: string | null | undefined;
      oldAssetId: string | undefined;
    }> = [
      {
        field: "heroImage",
        nextAssetId: heroAssetId,
        oldAssetId: current.heroImage?.asset?._ref,
      },
      {
        field: "aboutPortrait",
        nextAssetId: aboutPortraitAssetId,
        oldAssetId: current.aboutPortrait?.asset?._ref,
      },
      {
        field: "aboutBackground",
        nextAssetId: aboutBackgroundAssetId,
        oldAssetId: current.aboutBackground?.asset?._ref,
      },
    ];

    const setFields: Record<string, unknown> = {};
    const unsetFields: string[] = [];
    const oldAssetsToCheck: string[] = [];

    for (const item of fieldMap) {
      if (item.nextAssetId === undefined) continue;

      if (item.nextAssetId === null) {
        unsetFields.push(item.field);
        if (item.oldAssetId) oldAssetsToCheck.push(item.oldAssetId);
      } else {
        const exists = await sanityImageAssetExists(item.nextAssetId);
        if (!exists) {
          return NextResponse.json(
            { error: "La imagen seleccionada no existe en Sanity." },
            { status: 400, headers: NO_STORE_HEADERS }
          );
        }
        setFields[item.field] = buildImageFieldValue(item.nextAssetId);
        if (item.oldAssetId && item.oldAssetId !== item.nextAssetId) {
          oldAssetsToCheck.push(item.oldAssetId);
        }
      }
    }

    const writeClient = getSanityWriteClient();
    const tx = writeClient.transaction();

    if (!current.exists) {
      tx.createIfNotExists({
        _id: SITE_SETTINGS_DOC_ID,
        _type: "siteSettings",
      });
    }

    tx.patch(SITE_SETTINGS_DOC_ID, (p) => {
      let patch = current.exists && _rev ? p.ifRevisionId(_rev) : p;
      if (Object.keys(setFields).length > 0) {
        patch = patch.set(setFields);
      }
      if (unsetFields.length > 0) {
        patch = patch.unset(unsetFields);
      }
      return patch;
    });

    await tx.commit();

    revalidateSanityContent("siteSettings");

    const assetCleanup = await cleanupUnreferencedAssets(oldAssetsToCheck);
    const updated = await getAdminSiteSettings();

    return NextResponse.json(
      { ok: true, settings: updated, assetCleanup },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    if (isRevisionConflictError(err)) {
      return NextResponse.json(
        {
          error:
            "Conflicto de revisión: la configuración fue modificada en otra sesión. Recarga antes de guardar.",
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
    console.error("Admin update site settings error:", err instanceof Error ? err.message : "Unknown error");
    return NextResponse.json(
      { error: "No fue posible actualizar la configuración del sitio." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
