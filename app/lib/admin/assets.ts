import { getSanityRawWriteClient, getSanityWriteClient } from "@/sanity/lib/writeClient";

const SANITY_IMAGE_ASSET_ID_RE = /^image-[a-zA-Z0-9]+-\d+x\d+-[a-zA-Z0-9]+$/;

export interface AssetCleanupFailure {
  assetId: string;
  reason: string;
}

export interface AssetCleanupResult {
  checked: string[];
  deleted: string[];
  preserved: string[];
  failed: AssetCleanupFailure[];
}

export interface ExistingSanityAsset {
  _id: string;
  url: string;
  originalFilename?: string;
  width?: number;
  height?: number;
  lqip?: string;
  size?: number;
  referenceCount: number;
}

export function isValidImageAssetId(assetId: string | undefined | null): assetId is string {
  return typeof assetId === "string" && SANITY_IMAGE_ASSET_ID_RE.test(assetId);
}

/**
 * Verifies that an image asset ID exists in Sanity before referencing it.
 */
export async function sanityImageAssetExists(assetId: string): Promise<boolean> {
  if (!isValidImageAssetId(assetId)) return false;
  const rawClient = getSanityRawWriteClient();
  const foundId = await rawClient.fetch<string | null>(
    `*[_type == "sanity.imageAsset" && _id == $assetId][0]._id`,
    { assetId }
  );
  return foundId === assetId;
}

/**
 * Lists existing Sanity image assets for cover & photo reference selection.
 * Never performs binary uploads.
 */
export async function listExistingSanityAssets(options?: {
  search?: string;
  limit?: number;
}): Promise<ExistingSanityAsset[]> {
  const rawClient = getSanityRawWriteClient();
  const limit = Math.min(Math.max(options?.limit ?? 60, 1), 120);
  const search = options?.search?.trim();

  if (search) {
    const pattern = `*${search}*`;
    return rawClient.fetch<ExistingSanityAsset[]>(
      `*[_type == "sanity.imageAsset" && (originalFilename match $pattern || _id match $pattern)] | order(_createdAt desc)[0...$limit] {
        _id,
        url,
        originalFilename,
        "width": metadata.dimensions.width,
        "height": metadata.dimensions.height,
        "lqip": metadata.lqip,
        size,
        "referenceCount": count(*[references(^._id)])
      }`,
      { pattern, limit }
    );
  }

  return rawClient.fetch<ExistingSanityAsset[]>(
    `*[_type == "sanity.imageAsset"] | order(_createdAt desc)[0...$limit] {
      _id,
      url,
      originalFilename,
      "width": metadata.dimensions.width,
      "height": metadata.dimensions.height,
      "lqip": metadata.lqip,
      size,
      "referenceCount": count(*[references(^._id)])
    }`,
    { limit }
  );
}

/**
 * Permanently deletes Sanity image assets ONLY when their remaining reference
 * count across BOTH published documents and Studio drafts is zero.
 *
 * Must be invoked strictly AFTER the corresponding document mutation succeeds.
 * Failures are captured and returned separately so callers never falsely report
 * that the document mutation failed.
 */
export async function cleanupUnreferencedAssets(
  candidateAssetIds: Array<string | undefined | null>
): Promise<AssetCleanupResult> {
  const uniqueIds = Array.from(
    new Set(candidateAssetIds.filter((id): id is string => isValidImageAssetId(id)))
  );

  const result: AssetCleanupResult = {
    checked: uniqueIds,
    deleted: [],
    preserved: [],
    failed: [],
  };

  if (uniqueIds.length === 0) return result;

  const rawClient = getSanityRawWriteClient();
  const writeClient = getSanityWriteClient();

  for (const assetId of uniqueIds) {
    try {
      const remainingRefs = await rawClient.fetch<number>(
        `count(*[references($assetId)])`,
        { assetId }
      );

      if (remainingRefs > 0) {
        result.preserved.push(assetId);
        continue;
      }

      await writeClient.delete(assetId);
      result.deleted.push(assetId);
    } catch (err) {
      const reason =
        err instanceof Error ? err.message : "Failed to clean up asset";
      console.error(`Asset cleanup failed for ${assetId}:`, reason);
      result.failed.push({ assetId, reason });
    }
  }

  return result;
}
