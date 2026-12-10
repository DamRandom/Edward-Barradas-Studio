import { revalidatePath, revalidateTag } from "next/cache";

export type RevalidationTarget =
  | "collection"
  | "siteSettings"
  | "instagramPost"
  | "all";

/**
 * Centralized on-demand revalidation helper for Sanity mutations.
 * Preserves existing ISR caching while ensuring immediate public updates.
 */
export function revalidateSanityContent(target: RevalidationTarget): void {
  if (target === "collection") {
    revalidateTag("collection", "default");
    revalidatePath("/", "page");
    revalidatePath("/gallery", "page");
    return;
  }

  if (target === "siteSettings") {
    revalidateTag("siteSettings", "default");
    revalidatePath("/", "page");
    return;
  }

  if (target === "instagramPost") {
    revalidateTag("instagramPost", "default");
    revalidatePath("/", "page");
    return;
  }

  revalidateTag("collection", "default");
  revalidateTag("siteSettings", "default");
  revalidateTag("instagramPost", "default");
  revalidatePath("/", "page");
  revalidatePath("/gallery", "page");
}
