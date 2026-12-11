import { z } from "zod";
import type { SanityImageData } from "@/app/types";
import { SANITY_ASSET_ID_SCHEMA } from "@/app/lib/admin/collections";
import { getSanityRawWriteClient } from "@/sanity/lib/writeClient";

export const SITE_SETTINGS_DOC_ID = "siteSettings";

const OPTIONAL_ASSET_OR_NULL = z.union([SANITY_ASSET_ID_SCHEMA, z.null()]).optional();

export const updateSiteSettingsSchema = z
  .object({
    _rev: z.string().trim().min(1).optional(),
    heroAssetId: OPTIONAL_ASSET_OR_NULL,
    aboutPortraitAssetId: OPTIONAL_ASSET_OR_NULL,
    aboutBackgroundAssetId: OPTIONAL_ASSET_OR_NULL,
  })
  .refine(
    (data) =>
      data.heroAssetId !== undefined ||
      data.aboutPortraitAssetId !== undefined ||
      data.aboutBackgroundAssetId !== undefined,
    { message: "Debe proporcionar al menos una imagen para actualizar." }
  );

export interface AdminSiteSettings {
  exists: boolean;
  _id: string;
  _rev?: string;
  heroImage?: SanityImageData;
  aboutPortrait?: SanityImageData;
  aboutBackground?: SanityImageData;
  hasDraft: boolean;
}

const IMAGE_PROJECTION = `{
  asset,
  hotspot,
  crop,
  "url": asset->url,
  "width": asset->metadata.dimensions.width,
  "height": asset->metadata.dimensions.height,
  "aspectRatio": asset->metadata.dimensions.aspectRatio,
  "lqip": asset->metadata.lqip
}`;

export async function getAdminSiteSettings(): Promise<AdminSiteSettings> {
  const rawClient = getSanityRawWriteClient();
  const [doc, draftId] = await Promise.all([
    rawClient.fetch<{
      _id: string;
      _rev: string;
      heroImage?: SanityImageData;
      aboutPortrait?: SanityImageData;
      aboutBackground?: SanityImageData;
    } | null>(
      `*[_type == "siteSettings" && _id == $id][0] {
        _id,
        _rev,
        "heroImage": heroImage ${IMAGE_PROJECTION},
        "aboutPortrait": aboutPortrait ${IMAGE_PROJECTION},
        "aboutBackground": aboutBackground ${IMAGE_PROJECTION}
      }`,
      { id: SITE_SETTINGS_DOC_ID }
    ),
    rawClient.fetch<string | null>(
      `*[_type == "siteSettings" && _id == $draftId][0]._id`,
      { draftId: `drafts.${SITE_SETTINGS_DOC_ID}` }
    ),
  ]);

  if (!doc) {
    return {
      exists: false,
      _id: SITE_SETTINGS_DOC_ID,
      hasDraft: Boolean(draftId),
    };
  }

  return {
    exists: true,
    _id: doc._id,
    _rev: doc._rev,
    heroImage: doc.heroImage,
    aboutPortrait: doc.aboutPortrait,
    aboutBackground: doc.aboutBackground,
    hasDraft: Boolean(draftId),
  };
}
