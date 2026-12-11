import { z } from "zod";
import type { SanityImageData } from "@/app/types";
import {
  SANITY_ASSET_ID_SCHEMA,
  SANITY_DOC_ID_SCHEMA,
} from "@/app/lib/admin/collections";
import { getSanityRawWriteClient } from "@/sanity/lib/writeClient";

export const PERMANENT_INSTAGRAM_SLOTS = 8;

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

/**
 * Only slot replacement fields are permitted. `.strict()` ensures attempts to
 * pass `isActive` or unknown fields are rejected server-side with HTTP 400.
 */
export const replaceInstagramSlotSchema = z
  .object({
    _rev: z.string().trim().min(1, "Falta la revisión del documento (_rev)."),
    title: z
      .string()
      .trim()
      .min(1, "El título no puede estar vacío.")
      .max(120)
      .optional(),
    imageAssetId: SANITY_ASSET_ID_SCHEMA.optional(),
    url: HTTP_URL_SCHEMA.optional(),
    publishedAt: z.string().datetime({ offset: true }).optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.title !== undefined ||
      data.imageAssetId !== undefined ||
      data.url !== undefined ||
      data.publishedAt !== undefined,
    { message: "Debe proporcionar al menos un campo para sustituir." }
  );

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

export interface InstagramSlotsIntegrity {
  expectedCount: number;
  actualCount: number;
  inactiveCount: number;
  valid: boolean;
  error?: string;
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

export function evaluateInstagramSlotsIntegrity(
  posts: AdminInstagramPost[]
): InstagramSlotsIntegrity {
  const actualCount = posts.length;
  const inactiveCount = posts.filter((p) => !p.isActive).length;

  if (actualCount !== PERMANENT_INSTAGRAM_SLOTS) {
    return {
      expectedCount: PERMANENT_INSTAGRAM_SLOTS,
      actualCount,
      inactiveCount,
      valid: false,
      error: `Inconsistencia en el Diario de Instagram: se esperaban exactamente ${PERMANENT_INSTAGRAM_SLOTS} espacios permanentes, pero Sanity contiene ${actualCount} documento(s). No se han realizado cambios automáticos; revisa el dataset antes de continuar.`,
    };
  }

  if (inactiveCount > 0) {
    return {
      expectedCount: PERMANENT_INSTAGRAM_SLOTS,
      actualCount,
      inactiveCount,
      valid: false,
      error: `Inconsistencia en el Diario de Instagram: hay ${inactiveCount} espacio(s) marcado(s) como oculto(s) en Sanity. Todos los ${PERMANENT_INSTAGRAM_SLOTS} espacios deben permanecer activos.`,
    };
  }

  return {
    expectedCount: PERMANENT_INSTAGRAM_SLOTS,
    actualCount,
    inactiveCount: 0,
    valid: true,
  };
}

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

  return published.map((doc) => ({
    _id: doc._id,
    _rev: doc._rev,
    title: doc.title,
    image: doc.image,
    url: doc.url,
    publishedAt: doc.publishedAt,
    _createdAt: doc._createdAt,
    isActive: doc.isActive !== false,
    hasDraft: draftSet.has(doc._id),
  }));
}

export async function getAdminInstagramSlotsState(): Promise<{
  posts: AdminInstagramPost[];
  integrity: InstagramSlotsIntegrity;
}> {
  const posts = await listAdminInstagramPosts();
  const integrity = evaluateInstagramSlotsIntegrity(posts);
  return { posts, integrity };
}

export async function getAdminInstagramPost(
  id: string
): Promise<AdminInstagramPost | null> {
  const rawClient = getSanityRawWriteClient();
  const [published, draftId] = await Promise.all([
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
      `*[_type == "instagramPost" && _id == $id][0] {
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
    rawClient.fetch<string | null>(`*[_id == $draftId][0]._id`, {
      draftId: `drafts.${id}`,
    }),
  ]);

  if (!published) return null;

  return {
    _id: published._id,
    _rev: published._rev,
    title: published.title,
    image: published.image,
    url: published.url,
    publishedAt: published.publishedAt,
    _createdAt: published._createdAt,
    isActive: published.isActive !== false,
    hasDraft: Boolean(draftId),
  };
}
