"use client";

import Image, { type ImageProps } from "next/image";
import {
  getSanityImageDimensions,
  getSanityObjectPosition,
  resolveSanityImageUrl,
  sanityImageLoader,
} from "@/sanity/lib/image";
import type { SanityImageData } from "@/app/types";

interface SanityImageProps extends Omit<ImageProps, "src" | "loader"> {
  image?: SanityImageData | string | null;
  fallbackSrc?: string;
}

/**
 * Unified Sanity-aware Image component.
 *
 * - Uses @sanity/image-url + custom Sanity CDN loader so responsive srcSet
 *   widths and AVIF/WebP formats are served directly from cdn.sanity.io
 *   (eliminating double optimization via /_next/image).
 * - Automatically applies Sanity LQIP blur placeholders when available.
 * - Automatically applies Sanity hotspot focal point (objectPosition) when set.
 * - Falls back cleanly to standard Next.js Image optimization for local assets
 *   without passing non-default quality values to the default optimizer.
 */
export default function SanityImage({
  image,
  fallbackSrc,
  alt,
  placeholder,
  blurDataURL,
  style,
  width,
  height,
  fill,
  quality,
  ...props
}: SanityImageProps) {
  const imageData = typeof image === "object" && image !== null ? image : undefined;
  const src = resolveSanityImageUrl(image) ?? fallbackSrc;

  if (!src) return null;

  const isSanityCdn = src.startsWith("https://cdn.sanity.io/");
  const lqip = blurDataURL ?? imageData?.lqip;
  const resolvedPlaceholder = placeholder ?? (lqip ? "blur" : "empty");
  const resolvedQuality = isSanityCdn ? quality : undefined;

  const objectPosition = !style?.objectPosition
    ? getSanityObjectPosition(imageData)
    : undefined;

  const mergedStyle = objectPosition ? { objectPosition, ...style } : style;

  if (fill) {
    return (
      <Image
        {...props}
        alt={alt}
        src={src}
        fill
        quality={resolvedQuality}
        loader={isSanityCdn ? sanityImageLoader : undefined}
        placeholder={resolvedPlaceholder}
        blurDataURL={lqip}
        style={mergedStyle}
      />
    );
  }

  const dimensions = getSanityImageDimensions(imageData);

  return (
    <Image
      {...props}
      alt={alt}
      src={src}
      width={width ?? dimensions.width}
      height={height ?? dimensions.height}
      quality={resolvedQuality}
      loader={isSanityCdn ? sanityImageLoader : undefined}
      placeholder={resolvedPlaceholder}
      blurDataURL={lqip}
      style={mergedStyle}
    />
  );
}
