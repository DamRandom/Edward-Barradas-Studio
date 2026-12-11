import { z } from "zod";
import type { SanityImageData } from "@/app/types";
import {
  SANITY_ASSET_ID_SCHEMA,
  SANITY_DOC_ID_SCHEMA,
} from "@/app/lib/admin/collections";
import { getSanityRawWriteClient } from "@/sanity/lib/writeClient";

export const PUBLIC_INSTAGRAM_DISPLAY_LIMIT = 8;

const HTTP_URL_SCHEMA = z
  .string()
  .trim()
  .url("Ingresa una URL válida (ej. https://www.instagram.com/p/...).")
  .refine(
    (val) => {
      try {
        const parsed = new URL(val);
        return parsed.protocol === "https:" || parsed.protocol === "http:";
      } catch {
        return false;
      }
    },
    { message: "La URL debe comenzar con http:// o https://." }
  );

export const createInstagramPostSchema = z.object({
  title: z.string().trim().min(1, "El título interno es obligatorio.").max(120),
  imageAssetId: SANITY_ASSET_ID_SCHEMA,
  url: HTTP_URL_SCHEMA,
  publishedAt: z.string().datetime({ offset: true }).optional(),
  isActive: z.boolean().optional(),
});

export const updateInstagramPostSchema = z
  .object({
    _rev: z.string().trim().min(1, "Falta la revisión del documento (_rev)."),
    title: z.string().trim().min(1, "El título no puede estar vacío.").max(120).optional(),
    imageAssetId: SANITY_ASSET_ID_SCHEMA.optional(),
    url: HTTP_URL_SCHEMA.optional(),
    publishedAt: z.string().datetime({ offset: true }).optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.imageAssetId !== undefined ||
      data.url !== undefined ||
      data.publishedAt !== undefined ||
      data.isActive !== undefined,
    { message: "Debe proporcionar al menos un campo para actualizar." }
  );

export const deleteInstagramPostSchema = z.object({
  _rev: z.string().trim().min(1, "Falta la revisión del documento (_rev)."),
});

export const swapInstagramOrderSchema = z.object({
  first: z.object({
    id: SANITY_DOC_ID_SCHEMA,
    _rev: z.string().trim().min(1),
  }),
  second: z.object({
    id: SANITY_DOC_ID_SCHEMA,
    _rev: z.string().trim().min(1),
  }),
});

export interface AdminInstagramPost {
  _id: string;
  _rev: string;
  title: string;
  image?: SanityImageData;
  url: string;
  publishedAt?: string;
  _createdAt: string;
  isActive: boolean;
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

export async function listAdminInstagramPosts(): Promise<AdminInstagramPost[]> {
  const rawClient = getSanityRawWriteClient();
  const [published, draftIds] = await Promise.all([
    rawClient.fetch<
      Array<{
        _id: string;
        _rev: string;
        title: string;
        image?: SanityImageData;
        url: string;
        publishedAt?: string;
        _createdAt: string;
        isActive?: boolean;
      }>
    >(
      `*[_type == "instagramPost" && !(_id in path("drafts.**"))] | order(publishedAt desc, _createdAt desc) {
        _id,
        _rev,
        title,
        "image": image ${IMAGE_PROJECTION},
        url,
        publishedAt,
        _createdAt,
        isActive
      }`
    ),
    rawClient.fetch<string[]>(
      `*[_type == "instagramPost" && _id in path("drafts.**")]._id`
    ),
  ]);

  const draftSet = new Set(draftIds.map((id) => id.replace(/^drafts\./, "")));

  return published.map((post) => ({
    ...post,
    isActive: post.isActive ?? true,
    hasDraft: draftSet.has(post._id),
  }));
}

export async function getAdminInstagramPost(
  id: string
): Promise<AdminInstagramPost | null> {
  const rawClient = getSanityRawWriteClient();
  const [doc, draftId] = await Promise.all([
    rawClient.fetch<{
      _id: string;
      _rev: string;
      title: string;
      image?: SanityImageData;
      url: string;
      publishedAt?: string;
      _createdAt: string;
      isActive?: boolean;
    } | null>(
      `*[_type == "instagramPost" && _id == $id && !(_id in path("drafts.**"))][0] {
        _id,
        _rev,
        title,
        "image": image ${IMAGE_PROJECTION},
        url,
        publishedAt,
        _createdAt,
        isActive
      }`,
      { id }
    ),
    rawClient.fetch<string | null>(
      `*[_type == "instagramPost" && _id == $draftId][0]._id`,
      { draftId: `drafts.${id}` }
    ),
  ]);

  if (!doc) return null;

  return {
    ...doc,
    isActive: doc.isActive ?? true,
    hasDraft: Boolean(draftId),
  };
}
