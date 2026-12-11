"use client";

import { useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import LoadingSpinner from "./LoadingSpinner";
import SanityImage from "./SanityImage";
import type { SanityImageData } from "@/app/types";

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * Generic photo shape accepted by the Lightbox.
 * Compatible with both SanityPhoto (from CollectionCard/CollectionModal)
 * and FeedItem (from GalleryGrid/PhotoLightbox).
 */
export interface LightboxPhoto {
  url: string;
  image?: SanityImageData;
  title?: string;
  date?: string;
  tags?: string[];
}

interface LightboxProps {
  isOpen: boolean;
  onClose: () => void;
  photos: LightboxPhoto[];
  initialIndex?: number;
  collectionName?: string;
  defaultViewMode?: "grid" | "photo";
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function Lightbox({
  isOpen,
  onClose,
  photos,
  initialIndex = 0,
  collectionName,
  defaultViewMode = "grid",
}: LightboxProps) {
  const [viewMode, setViewMode] = useState<"grid" | "photo">(defaultViewMode);
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [errorUrl, setErrorUrl] = useState<string | null>(null);
  const [isZoomed, setIsZoomed] = useState(false);
  const [mousePos, setMousePos] = useState({ x: 50, y: 50 });

  const handleNext = useCallback(
    () => setCurrentIndex((prev) => (prev + 1) % photos.length),
    [photos.length]
  );

  const handlePrev = useCallback(
    () => setCurrentIndex((prev) => (prev - 1 + photos.length) % photos.length),
    [photos.length]
  );

  // Lock body scroll while open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isZoomed) {
          setIsZoomed(false);
        } else if (viewMode === "photo" && photos.length > 1) {
          setViewMode("grid");
        } else {
          onClose();
        }
      }
      if (viewMode === "photo" && !isZoomed) {
        if (e.key === "ArrowRight") handleNext();
        if (e.key === "ArrowLeft") handlePrev();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, isZoomed, viewMode, photos.length, handleNext, handlePrev, onClose]);

  if (!isOpen || photos.length === 0) return null;

  const safeIndex = Math.min(Math.max(0, currentIndex), photos.length - 1);
  const currentPhoto = photos[safeIndex];
  const hasMultiple = photos.length > 1;
  const hasError = errorUrl === currentPhoto.url;
  const isImageLoading = loadedUrl !== currentPhoto.url && !hasError;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isZoomed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setMousePos({
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label={collectionName ? `Galería: ${collectionName}` : "Visor de fotografías"}
    >
      {/* Backdrop */}
      <motion.div
        className="absolute inset-0 bg-[#f5f1ea]/97 backdrop-blur-md"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.4, ease: "easeInOut" }}
        onClick={onClose}
      />

      <motion.div
        className="relative w-full h-full flex flex-col z-10 overflow-hidden"
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.98 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
      >
        {/* Header Bar */}
        <div className="relative z-30 flex items-center justify-between px-6 py-4 md:px-10 md:py-5 border-b border-black/10 bg-[#f5f1ea]/90 backdrop-blur-sm shrink-0">
          <div className="flex items-center gap-3 md:gap-4">
            {viewMode === "photo" && hasMultiple && (
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className="flex items-center gap-2 text-[10px] uppercase tracking-[0.25em] text-foreground/70 hover:text-accent-gold transition-colors py-1.5 px-3 border border-black/15 rounded-full hover:border-accent-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-gold"
                aria-label="Volver a la cuadrícula"
              >
                <span>←</span>
                <span>Cuadrícula</span>
              </button>
            )}

            {collectionName && (
              <div className="flex items-center gap-3">
                <h2 className="font-serif font-light text-foreground text-lg md:text-2xl tracking-wide">
                  {collectionName}
                </h2>
                <span className="text-[9px] uppercase tracking-[0.25em] text-foreground/55 font-sans border-l border-black/15 pl-3 hidden sm:inline">
                  {photos.length} {photos.length === 1 ? "foto" : "fotos"}
                </span>
              </div>
            )}
          </div>

          <button
            id="lightbox-close"
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 text-[9px] uppercase tracking-[0.35em] text-gray-warm hover:text-foreground transition-colors duration-300 px-3 py-1.5 border border-black/15 hover:border-black/35 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-gold"
            aria-label="Cerrar ventana"
          >
            <span>Cerrar</span>
            <span className="text-xs">✕</span>
          </button>
        </div>

        {/* ── GRID VIEW ────────────────────────────────────────────────── */}
        {viewMode === "grid" && (
          <div className="flex-1 overflow-y-auto px-6 py-8 md:px-12 md:py-10 max-w-7xl mx-auto w-full">
            <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between border-b border-black/10 pb-4 gap-2">
              <span className="text-[10px] uppercase tracking-[0.35em] text-foreground/60 font-medium">
                Carpeta de fotografías / {collectionName ?? "Galería"}
              </span>
              <span className="text-[9px] uppercase tracking-[0.25em] text-accent-gold font-light">
                Selecciona una foto para ampliar
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4 md:gap-5 pb-12">
              {photos.map((photo, idx) => (
                <LightboxThumbnail
                  key={photo.url + idx}
                  photo={photo}
                  idx={idx}
                  photosLength={photos.length}
                  collectionName={collectionName}
                  onSelect={() => {
                    setCurrentIndex(idx);
                    setViewMode("photo");
                  }}
                />
              ))}
            </div>
          </div>
        )}

        {/* ── PHOTO DETAIL VIEW ────────────────────────────────────────── */}
        {viewMode === "photo" && (
          <div className="flex-1 w-full flex flex-col justify-between overflow-hidden relative">
            {/* Viewer area */}
            <div className="flex-1 w-full flex items-center justify-center p-4 md:p-12 relative overflow-hidden pointer-events-none">
              <div className="relative w-full h-full flex items-center justify-center pointer-events-auto">
                {/* Loading spinner */}
                {isImageLoading && !hasError && (
                  <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
                    <LoadingSpinner size="md" label="Cargando fotografía..." />
                  </div>
                )}

                {/* Error fallback */}
                {hasError && (
                  <div className="flex flex-col items-center justify-center py-12 px-6 text-center border border-black/10 rounded-xs bg-background/50 max-w-sm mx-auto z-10">
                    <p className="text-[10px] uppercase tracking-[0.3em] text-foreground/60 mb-3">
                      No fue posible cargar la fotografía
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorUrl(null);
                        setLoadedUrl(null);
                      }}
                      className="text-[9px] uppercase tracking-[0.25em] text-accent-gold underline hover:text-foreground transition-colors"
                    >
                      Reintentar
                    </button>
                  </div>
                )}

                {!hasError && (
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={currentIndex}
                      initial={{ opacity: 0, filter: "blur(6px)", scale: 0.98 }}
                      animate={{
                        opacity: isImageLoading ? 0 : 1,
                        filter: "blur(0px)",
                        scale: isZoomed ? 2 : 1,
                        x: isZoomed ? `${50 - mousePos.x}%` : "0%",
                        y: isZoomed ? `${50 - mousePos.y}%` : "0%",
                      }}
                      exit={{ opacity: 0, filter: "blur(6px)", scale: 0.98 }}
                      transition={{ duration: 0.35, ease: "easeOut" }}
                      className={`relative w-full h-full flex items-center justify-center ${
                        isZoomed ? "cursor-zoom-out" : "cursor-zoom-in"
                      }`}
                      onClick={() => {
                        if (!isImageLoading) setIsZoomed((z) => !z);
                      }}
                      onMouseMove={handleMouseMove}
                    >
                      <SanityImage
                        image={currentPhoto.image ?? currentPhoto.url}
                        alt={currentPhoto.title ?? collectionName ?? `Foto ${safeIndex + 1}`}
                        fill
                        className="object-contain saturate-[0.95]"
                        sizes="100vw"
                        quality={90}
                        priority
                        onLoad={() => setLoadedUrl(currentPhoto.url)}
                        onError={() => setErrorUrl(currentPhoto.url)}
                      />
                    </motion.div>
                  </AnimatePresence>
                )}

                {/* Navigation arrows */}
                {hasMultiple && !isZoomed && (
                  <>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePrev();
                      }}
                      className="absolute left-0 h-full w-1/5 flex items-center justify-start group outline-none cursor-w-resize"
                      aria-label="Foto anterior"
                    >
                      <span className="text-2xl md:text-4xl font-light text-foreground/30 group-hover:text-foreground transition-all duration-300 -translate-x-1 group-hover:translate-x-2 ml-4 p-2 bg-background/40 backdrop-blur-xs rounded-full">
                        ←
                      </span>
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleNext();
                      }}
                      className="absolute right-0 h-full w-1/5 flex items-center justify-end group outline-none cursor-e-resize"
                      aria-label="Siguiente foto"
                    >
                      <span className="text-2xl md:text-4xl font-light text-foreground/30 group-hover:text-foreground transition-all duration-300 translate-x-1 group-hover:-translate-x-2 mr-4 p-2 bg-background/40 backdrop-blur-xs rounded-full">
                        →
                      </span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Bottom bar with metadata & thumbnail strip */}
            {currentPhoto && !isZoomed && (
              <div className="w-full bg-[#f5f1ea]/90 backdrop-blur-sm border-t border-black/10 px-4 py-3 md:px-8 flex flex-col items-center gap-3 z-30 shrink-0">
                {/* Metadata info */}
                <div className="flex flex-wrap items-center justify-center gap-4 text-center">
                  {currentPhoto.tags && currentPhoto.tags.length > 0 && (
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {currentPhoto.tags.map((tag) => (
                        <span
                          key={tag}
                          className="text-[8px] uppercase tracking-widest text-foreground/70 bg-foreground/[0.06] px-2.5 py-0.5 border border-foreground/[0.08] rounded-xs"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {hasMultiple && (
                    <span className="text-[9px] uppercase tracking-[0.3em] text-foreground/40 font-mono">
                      {currentIndex + 1} / {photos.length}
                    </span>
                  )}
                </div>

                {/* Thumbnails strip */}
                {hasMultiple && (
                  <div className="w-full max-w-2xl flex items-center justify-center gap-2 overflow-x-auto py-1 px-2 no-scrollbar">
                    {photos.map((p, idx) => (
                      <button
                        key={p.url + idx}
                        onClick={() => setCurrentIndex(idx)}
                        className={`relative shrink-0 w-10 h-10 md:w-12 md:h-12 overflow-hidden rounded-xs border transition-all duration-300 ${
                          currentIndex === idx
                            ? "border-accent-gold ring-2 ring-accent-gold/40 scale-105 opacity-100"
                            : "border-black/15 opacity-40 hover:opacity-90"
                        }`}
                        aria-label={`Ir a foto ${idx + 1}`}
                      >
                        <SanityImage
                          image={p.image ?? p.url}
                          alt=""
                          fill
                          className="object-cover"
                          sizes="48px"
                          quality={60}
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </motion.div>
    </div>
  );
}

function LightboxThumbnail({
  photo,
  idx,
  photosLength,
  collectionName,
  onSelect,
}: {
  photo: LightboxPhoto;
  idx: number;
  photosLength: number;
  collectionName?: string;
  onSelect: () => void;
}) {
  const [loaded, setLoaded] = useState(false);

  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: Math.min(idx * 0.04, 0.4) }}
      onClick={onSelect}
      aria-label={`Ver foto ${idx + 1} de ${photosLength}`}
      className="group relative aspect-[3/4] w-full text-left overflow-hidden border border-black/10 bg-black/5 cursor-pointer rounded-xs hover:border-accent-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-gold transition-all duration-300 shadow-xs hover:shadow-lg"
    >
      {!loaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/[0.03]">
          <LoadingSpinner size="sm" />
        </div>
      )}
      <SanityImage
        image={photo.image ?? photo.url}
        alt={photo.title ?? collectionName ?? `Foto ${idx + 1}`}
        fill
        quality={75}
        sizes="(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw"
        className={`object-cover saturate-[0.95] group-hover:scale-105 group-hover:saturate-100 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          loaded ? "opacity-100" : "opacity-0"
        }`}
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
      />

      {/* Dark gradient overlay on hover */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-end p-3 pointer-events-none">
        <span className="text-white text-[9px] uppercase tracking-[0.25em] font-light">
          Ver foto {idx + 1} / {photosLength}
        </span>
        {photo.tags && photo.tags.length > 0 && (
          <span className="text-white/60 text-[8px] uppercase tracking-wider line-clamp-1 mt-0.5">
            {photo.tags.slice(0, 2).join(" • ")}
          </span>
        )}
      </div>
    </motion.button>
  );
}

