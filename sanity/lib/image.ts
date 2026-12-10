import createImageUrlBuilder from '@sanity/image-url'
import type { SanityImageSource } from '@sanity/image-url/lib/types/types'
import type { ImageLoaderProps } from 'next/image'
import type { SanityImageData } from '@/app/types'

import { dataset, projectId } from '../env'

// https://www.sanity.io/docs/image-url
const builder = createImageUrlBuilder({ projectId, dataset })

export const urlFor = (source: SanityImageSource) => {
  return builder.image(source)
}

/**
 * Resolves a SanityImageData object (with asset/crop/hotspot) or raw URL string
 * into a base Sanity CDN URL with auto-format enabled.
 */
export function resolveSanityImageUrl(
  source?: SanityImageData | string | null
): string | null {
  if (!source) return null
  if (typeof source === 'string') return source

  if (source.asset?._ref) {
    return urlFor(source).auto('format').fit('max').url()
  }

  return source.url ?? null
}

/**
 * Computes effective display dimensions for a Sanity image, accounting for
 * Sanity Studio crop metadata when present so layout containers match the
 * exact cropped aspect ratio delivered by cdn.sanity.io.
 */
export function getSanityImageDimensions(
  source?: SanityImageData | null,
  fallback: { width: number; height: number } = { width: 800, height: 1000 }
): { width: number; height: number } {
  const rawWidth = source?.width
  const rawHeight = source?.height

  if (!rawWidth || !rawHeight || rawWidth <= 0 || rawHeight <= 0) {
    return fallback
  }

  const crop = source?.crop
  if (!crop) {
    return { width: rawWidth, height: rawHeight }
  }

  const horizontalScale = 1 - (crop.left ?? 0) - (crop.right ?? 0)
  const verticalScale = 1 - (crop.top ?? 0) - (crop.bottom ?? 0)

  if (horizontalScale <= 0 || verticalScale <= 0) {
    return { width: rawWidth, height: rawHeight }
  }

  return {
    width: Math.max(1, Math.round(rawWidth * horizontalScale)),
    height: Math.max(1, Math.round(rawHeight * verticalScale)),
  }
}

/**
 * Computes CSS object-position from Sanity hotspot coordinates, adjusting
 * into cropped coordinates when Sanity crop metadata is also present.
 */
export function getSanityObjectPosition(source?: SanityImageData | null): string | undefined {
  const hotspot = source?.hotspot
  if (!hotspot) return undefined

  const crop = source?.crop
  const horizontalScale = crop ? 1 - (crop.left ?? 0) - (crop.right ?? 0) : 1
  const verticalScale = crop ? 1 - (crop.top ?? 0) - (crop.bottom ?? 0) : 1

  const rawX =
    crop && horizontalScale > 0 ? (hotspot.x - (crop.left ?? 0)) / horizontalScale : hotspot.x
  const rawY =
    crop && verticalScale > 0 ? (hotspot.y - (crop.top ?? 0)) / verticalScale : hotspot.y

  const x = Math.min(1, Math.max(0, rawX))
  const y = Math.min(1, Math.max(0, rawY))

  return `${Math.round(x * 100)}% ${Math.round(y * 100)}%`
}

/**
 * Custom Next.js Image loader that delegates resizing, quality, and AVIF/WebP
 * format negotiation directly to Sanity's Fastly CDN (cdn.sanity.io), avoiding
 * redundant double-optimization through /_next/image.
 */
export function sanityImageLoader({ src, width, quality }: ImageLoaderProps): string {
  if (!src.startsWith('https://cdn.sanity.io/')) {
    return src
  }

  const url = new URL(src)
  url.searchParams.set('auto', 'format')
  url.searchParams.set('fit', 'max')
  url.searchParams.set('w', String(width))
  url.searchParams.set('q', String(quality ?? 80))
  return url.toString()
}
