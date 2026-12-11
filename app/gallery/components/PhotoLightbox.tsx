"use client";

import { motion, AnimatePresence } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import LoadingSpinner from "@/app/components/ui/LoadingSpinner";
import SanityImage from "@/app/components/ui/SanityImage";
import type { FeedItem } from "@/app/types";

interface PhotoLightboxProps {
  isOpen: boolean;
  onClose: () => void;
  items: FeedItem[];
  currentIndex: number;
  onNavigate: (newIndex: number) => void;
}

export default function PhotoLightbox({
  isOpen,
  onClose,
  items,
  currentIndex,
  onNavigate,
}: PhotoLightboxProps) {
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [errorUrl, setErrorUrl] = useState<string | null>(null);
  const currentItem = items[currentIndex];
  const hasError = !!currentItem && errorUrl === currentItem.url;
  const isImageLoading = !!currentItem && loadedUrl !== currentItem.url && !hasError;

  const handlePrev = useCallback(
    () => onNavigate(currentIndex > 0 ? currentIndex - 1 : items.length - 1),
    [currentIndex, items.length, onNavigate]
  );

  const handleNext = useCallback(
    () => onNavigate(currentIndex < items.length - 1 ? currentIndex + 1 : 0),
    [currentIndex, items.length, onNavigate]
  );

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") handlePrev();
      if (e.key === "ArrowRight") handleNext();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, handlePrev, handleNext]);

  if (!isOpen || !currentItem) return null;

  return (
    <AnimatePresence>
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={`Visor de fotografía: ${currentItem.title}`}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/92 backdrop-blur-md p-4 sm:p-8"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.3 }}
        onClick={onClose}
      >
        {/* Close */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-6 right-6 z-50 text-white/80 hover:text-white text-xs uppercase tracking-[0.3em] flex items-center gap-2 bg-white/10 px-4 py-2 rounded-full backdrop-blur-sm transition-all hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-gold"
          aria-label="Cerrar visor"
        >
          <span>Cerrar</span>
          <span className="text-sm">✕</span>
        </button>

        {/* Navigation */}
        {items.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); handlePrev(); }}
              className="absolute left-4 sm:left-8 top-1/2 -translate-y-1/2 z-50 text-white/80 hover:text-white text-2xl p-3 bg-white/10 hover:bg-white/20 rounded-full backdrop-blur-sm transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-gold"
              aria-label="Foto anterior"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); handleNext(); }}
              className="absolute right-4 sm:right-8 top-1/2 -translate-y-1/2 z-50 text-white/80 hover:text-white text-2xl p-3 bg-white/10 hover:bg-white/20 rounded-full backdrop-blur-sm transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-gold"
              aria-label="Siguiente foto"
            >
              ›
            </button>
          </>
        )}

        {/* Main content */}
        <div
          className="relative max-w-5xl max-h-[88vh] flex flex-col items-center justify-center"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Photo */}
          <div className="relative min-h-[45vh] sm:min-h-[55vh] max-h-[75vh] w-full flex items-center justify-center overflow-hidden">
            {/* Loading spinner */}
            {isImageLoading && !hasError && (
              <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
                <LoadingSpinner size="md" label="Cargando fotografía..." />
              </div>
            )}

            {/* Error fallback */}
            {hasError && (
              <div className="flex flex-col items-center justify-center py-16 px-6 text-center border border-white/10 rounded-xs bg-white/5 max-w-md mx-auto">
                <p className="text-[10px] uppercase tracking-[0.3em] text-white/50 mb-3">
                  No fue posible cargar la fotografía
                </p>
                <button
                  onClick={() => {
                    setErrorUrl(null);
                    setLoadedUrl(null);
                  }}
                  className="text-[9px] uppercase tracking-[0.25em] text-accent-gold underline hover:text-white transition-colors"
                >
                  Reintentar
                </button>
              </div>
            )}

            {!hasError && (
              <motion.div
                key={currentItem.url}
                initial={{ opacity: 0 }}
                animate={{ opacity: isImageLoading ? 0 : 1 }}
                transition={{ duration: 0.35, ease: "easeOut" }}
                className="w-full h-full flex items-center justify-center"
              >
                <SanityImage
                  image={currentItem.image ?? currentItem.url}
                  alt={currentItem.title}
                  width={currentItem.image?.width ?? 1200}
                  height={currentItem.image?.height ?? 900}
                  sizes="(max-width: 1024px) 100vw, 1024px"
                  quality={90}
                  className="max-h-[75vh] max-w-full w-auto h-auto object-contain rounded-sm shadow-2xl"
                  priority
                  onLoad={() => setLoadedUrl(currentItem.url)}
                  onError={() => setErrorUrl(currentItem.url)}
                />
              </motion.div>
            )}
          </div>

          {/* Details & actions */}
          <div className="mt-5 w-full flex flex-col sm:flex-row items-center justify-between gap-4 text-white/90 px-2">
            <div>
              <span className="text-[9px] uppercase tracking-[0.35em] text-white/50 block">
                {currentItem.date ?? "Archivo Editorial"}
              </span>
              <h3 className="font-serif text-lg font-light tracking-wide text-white">
                {currentItem.title}
              </h3>
            </div>

            {currentItem.tags && currentItem.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {currentItem.tags.map((tag) => (
                  <span
                    key={tag}
                    className="text-[8px] uppercase tracking-widest text-white/80 bg-white/10 px-2.5 py-0.5 rounded-full"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            {/* Counter */}
            <span className="text-[9px] uppercase tracking-[0.3em] text-white/40">
              {currentIndex + 1} / {items.length}
            </span>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
