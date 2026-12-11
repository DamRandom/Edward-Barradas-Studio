"use client";

import { motion, AnimatePresence } from "framer-motion";
import { useState } from "react";
import Lightbox from "./Lightbox";
import LoadingSpinner from "./LoadingSpinner";
import SanityImage from "./SanityImage";
import type { SanityCollection } from "@/app/types";

interface CollectionCardProps {
  item: SanityCollection & { src: string }; // src required for rendering
  className?: string;
  aspectRatio?: string;
  onOpenStateChange?: (isOpen: boolean) => void;
}

export default function CollectionCard({
  item,
  className = "",
  aspectRatio = "aspect-[3/4]",
  onOpenStateChange,
}: CollectionCardProps) {
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [isImageLoaded, setIsImageLoaded] = useState(false);

  const handleOpen = () => {
    setIsLightboxOpen(true);
    onOpenStateChange?.(true);
  };

  const handleClose = () => {
    setIsLightboxOpen(false);
    onOpenStateChange?.(false);
  };

  const allTags = item.photos?.flatMap((p) => p.tags ?? []) ?? [];
  const uniqueTags = Array.from(new Set(allTags)).slice(0, 3);
  const photoCount = item.photos?.length ?? 0;

  // Map SanityPhoto[] to the shape expected by Lightbox
  const lightboxPhotos =
    item.photos?.map((p) => ({
      url: p.url,
      image: p.image,
      title: item.name,
      date: p.date,
      tags: p.tags,
    })) ?? [];

  return (
    <>
      <motion.article
        role="button"
        tabIndex={0}
        aria-label={`Abrir colección ${item.name} (${photoCount} ${photoCount === 1 ? "foto" : "fotos"})`}
        className={`group relative cursor-pointer break-inside-avoid mb-5 sm:mb-6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-gold ${className}`}
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.9, ease: "easeOut" }}
        onClick={handleOpen}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleOpen();
          }
        }}
      >
        <div className={`relative ${aspectRatio} overflow-hidden border border-black/[0.06] bg-black/5`}>
          {!isImageLoaded && (
            <div className="absolute inset-0 z-5 flex items-center justify-center bg-black/[0.03]">
              <LoadingSpinner size="sm" />
            </div>
          )}
          <SanityImage
            image={item.coverImage ?? item.src}
            alt={item.name}
            fill
            quality={80}
            sizes="(min-width:1024px) 33vw, 85vw"
            className={`object-cover transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] saturate-[0.9] group-hover:scale-[1.06] group-hover:saturate-110 ${
              isImageLoaded ? "opacity-100" : "opacity-0"
            }`}
            onLoad={() => setIsImageLoaded(true)}
            onError={() => setIsImageLoaded(true)}
          />

          {/* Editorial overlay — visible by default, fades on hover to reveal photo */}
          <div className="absolute inset-0 bg-foreground/72 transition-opacity duration-600 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:opacity-10 flex flex-col items-center justify-center p-6 pointer-events-none">
            <h3 className="font-serif text-background/95 text-xl font-light tracking-wide text-center transition-all duration-500 group-hover:opacity-0 group-hover:translate-y-2">
              {item.name}
            </h3>
            {uniqueTags.length > 0 && (
              <div className="flex flex-wrap justify-center gap-1.5 mt-4 transition-all duration-500 delay-50 group-hover:opacity-0 group-hover:translate-y-2">
                {uniqueTags.map((tag) => (
                  <span
                    key={tag}
                    className="text-[8px] uppercase tracking-widest text-foreground/80 bg-background/90 px-2.5 py-0.5"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
            <div className="mt-5 text-[9px] uppercase tracking-[0.3em] text-background/50 border-t border-background/15 pt-3 transition-all duration-500 delay-75 group-hover:opacity-0 group-hover:translate-y-2">
              {photoCount} {photoCount === 1 ? "foto" : "fotos"}
            </div>
          </div>
        </div>

      </motion.article>

      <AnimatePresence>
        {isLightboxOpen && (
          <Lightbox
            isOpen={isLightboxOpen}
            onClose={handleClose}
            photos={lightboxPhotos}
            collectionName={item.name}
          />
        )}
      </AnimatePresence>
    </>
  );
}
