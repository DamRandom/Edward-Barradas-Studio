// ─────────────────────────────────────────────────────────────────────────────
// Domain types — single source of truth for the entire application.
// Import from "@/app/types" everywhere; do NOT re-declare these inline.
// ─────────────────────────────────────────────────────────────────────────────

// ── Sanity CMS ───────────────────────────────────────────────────────────────

export interface SanityImageData {
  asset?: {
    _ref?: string;
    _type?: string;
  };
  hotspot?: {
    x: number;
    y: number;
    height: number;
    width: number;
  };
  crop?: {
    top: number;
    bottom: number;
    left: number;
    right: number;
  };
  url?: string;
  width?: number;
  height?: number;
  aspectRatio?: number;
  lqip?: string;
}

export interface SanityPhoto {
  _key?: string;
  url: string;
  image?: SanityImageData;
  date?: string;
  tags?: string[];
}

export interface SanityCollection {
  _id: string;
  name: string;
  publishedAt?: string;
  /** URL of the collection cover image (may be absent if no coverImage set in Sanity) */
  src?: string;
  coverImage?: SanityImageData;
  photos?: SanityPhoto[];
}

export interface SanitySiteSettings {
  heroImage?: SanityImageData | string;
  aboutPortrait?: SanityImageData | string;
  aboutBackground?: SanityImageData | string;
}

// ── UI / Feed ─────────────────────────────────────────────────────────────────

/** A single item in the masonry photo feed, derived from a SanityCollection. */
export interface FeedItem {
  id: string;
  url: string;
  image?: SanityImageData;
  title: string;
  date?: string;
  tags?: string[];
  collectionId?: string;
}

export interface InstagramPost {
  _id: string;
  image: SanityImageData | string;
  url: string;
}
