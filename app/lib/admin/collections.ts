import { randomBytes } from "crypto";
import { z } from "zod";
import type { SanityImageData } from "@/app/types";
import { getSanityRawWriteClient } from "@/sanity/lib/writeClient";

export const SANITY_ASSET_ID_SCHEMA = z
  .string()
  .trim()
  .regex(/^image-[a-zA-Z0-9]+-\d+x\d+-[a-zA-Z0-9]+$/, "Identificador de asset inválido.");

export const SANITY_DOC_ID_SCHEMA = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(/^[a-zA-Z0-9._-]+$/, "Identificador de documento inválido.");

export const PHOTO_KEY_SCHEMA = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/, "Clave de fotografía inválida.");

const DATE_SCHEMA = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha debe tener formato YYYY-MM-DD.");

const TAGS_SCHEMA = z
  .array(z.string().trim().min(1).max(48))
  .max(30)
  .transform((tags) => Array.from(new Set(tags)));

export const createCollectionSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio.").max(120),
  coverAssetId: SANITY_ASSET_ID_SCHEMA,
  publishedAt: z.string().datetime({ offset: true }).optional(),
});

export const updateCollectionSchema = z
  .object({
    _rev: z.string().trim().min(1, "Falta la revisión del documento (_rev)."),
    name: z.string().trim().min(1, "El nombre no puede estar vacío.").max(120).optional(),
    publishedAt: z.string().datetime({ offset: true }).optional(),
    coverAssetId: SANITY_ASSET_ID_SCHEMA.optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.publishedAt !== undefined ||
      data.coverAssetId !== undefined,
    { message: "Debe proporcionar al menos un campo para actualizar." }
  );

export const deleteCollectionSchema = z.object({
  _rev: z.string().trim().min(1, "Falta la revisión del documento (_rev)."),
});

export const addCollectionPhotoSchema = z.object({
  _rev: z.string().trim().min(1, "Falta la revisión del documento (_rev)."),
  assetId: SANITY_ASSET_ID_SCHEMA,
  date: DATE_SCHEMA.optional(),
  tags: TAGS_SCHEMA.optional(),
});

export const updateCollectionPhotoSchema = z
  .object({
    _rev: z.string().trim().min(1, "Falta la revisión del documento (_rev)."),
    date: z.union([DATE_SCHEMA, z.literal("")]).optional(),
    tags: TAGS_SCHEMA.optional(),
    assetId: SANITY_ASSET_ID_SCHEMA.optional(),
  })
  .refine(
    (data) =>
      data.date !== undefined ||
      data.tags !== undefined ||
      data.assetId !== undefined,
    { message: "Debe proporcionar al menos un campo para actualizar." }
  );

export const deleteCollectionPhotoSchema = z.object({
  _rev: z.string().trim().min(1, "Falta la revisión del documento (_rev)."),
});

export const reorderCollectionPhotosSchema = z.object({
  _rev: z.string().trim().min(1, "Falta la revisión del documento (_rev)."),
  orderedKeys: z.array(PHOTO_KEY_SCHEMA).min(1),
});

export interface AdminCollectionSummary {
  _id: string;
  _rev: string;
  name: string;
  publishedAt?: string;
  _createdAt: string;
  coverImage?: SanityImageData;
  photoCount: number;
  isMyChoice: boolean;
  hasDraft: boolean;
}

export interface AdminCollectionPhoto {
  _key: string;
  image?: SanityImageData;
  date?: string;
  tags?: string[];
}

export interface AdminCollectionDetail extends AdminCollectionSummary {
  photos: AdminCollectionPhoto[];
}

export function isMyChoiceName(name: string | undefined | null): boolean {
  return typeof name === "string" && name.trim().toLowerCase() === "my choice";
}

export function generatePhotoKey(): string {
  return randomBytes(6).toString("hex");
}

export function buildImageFieldValue(assetId: string) {
  return {
    _type: "image" as const,
    asset: {
      _type: "reference" as const,
      _ref: assetId,
    },
  };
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

export async function listAdminCollections(): Promise<AdminCollectionSummary[]> {
  const rawClient = getSanityRawWriteClient();
  const [published, draftIds] = await Promise.all([
    rawClient.fetch<
      Array<{
        _id: string;
        _rev: string;
        name: string;
        publishedAt?: string;
        _createdAt: string;
        coverImage?: SanityImageData;
        photoCount: number;
      }>
    >(
      `*[_type == "collection" && !(_id in path("drafts.**"))] | order(coalesce(publishedAt, _createdAt) desc) {
        _id,
        _rev,
        name,
        publishedAt,
        _createdAt,
        "coverImage": coverImage ${IMAGE_PROJECTION},
        "photoCount": count(coalesce(photos, []))
      }`
    ),
    rawClient.fetch<string[]>(
      `*[_type == "collection" && _id in path("drafts.**")]._id`
    ),
  ]);

  const draftIdSet = new Set(draftIds.map((id) => id.replace(/^drafts\./, "")));

  return published.map((col) => ({
    ...col,
    isMyChoice: isMyChoiceName(col.name),
    hasDraft: draftIdSet.has(col._id),
  }));
}

export async function getAdminCollection(
  id: string
): Promise<AdminCollectionDetail | null> {
  const rawClient = getSanityRawWriteClient();
  const [doc, draftId] = await Promise.all([
    rawClient.fetch<{
      _id: string;
      _rev: string;
      name: string;
      publishedAt?: string;
      _createdAt: string;
      coverImage?: SanityImageData;
      photos?: AdminCollectionPhoto[];
    } | null>(
      `*[_type == "collection" && _id == $id && !(_id in path("drafts.**"))][0] {
        _id,
        _rev,
        name,
        publishedAt,
        _createdAt,
        "coverImage": coverImage ${IMAGE_PROJECTION},
        "photos": coalesce(photos, [])[] {
          _key,
          "image": image ${IMAGE_PROJECTION},
          date,
          tags
        }
      }`,
      { id }
    ),
    rawClient.fetch<string | null>(
      `*[_type == "collection" && _id == $draftId][0]._id`,
      { draftId: `drafts.${id}` }
    ),
  ]);

  if (!doc) return null;

  const photos = doc.photos ?? [];
  return {
    _id: doc._id,
    _rev: doc._rev,
    name: doc.name,
    publishedAt: doc.publishedAt,
    _createdAt: doc._createdAt,
    coverImage: doc.coverImage,
    photoCount: photos.length,
    isMyChoice: isMyChoiceName(doc.name),
    hasDraft: Boolean(draftId),
    photos,
  };
}
