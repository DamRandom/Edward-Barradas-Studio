"use client";

import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useState, useRef } from "react";
import { useIsMobile } from "@/app/hooks/useMediaQuery";
import CollectionCard from "./ui/CollectionCard";
import LoadingSpinner from "./ui/LoadingSpinner";
import type { SanityCollection } from "@/app/types";

const slideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? 50 : direction < 0 ? -50 : 0,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (direction: number) => ({
    x: direction > 0 ? -50 : direction < 0 ? 50 : 0,
    opacity: 0,
  }),
};

interface GalleryPreviewProps {
  collections: SanityCollection[];
}

export default function GalleryPreview({ collections }: GalleryPreviewProps) {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isNavigating, setIsNavigating] = useState(false);
  const isDraggingRef = useRef(false);
  const isMobile = useIsMobile();

  // Filter collections with cover image
  const validCollections = (collections || []).filter(
    (item): item is SanityCollection & { src: string } => !!item.src
  );
  const total = validCollections.length;
  const safeIndex = total > 0 ? Math.min(Math.max(0, index), total - 1) : 0;

  // Auto-advance carousel on mobile (paused if any modal is open, or card touched/hovered/dragged)
  useEffect(() => {
    if (!isMobile || total <= 1 || isModalOpen || isPaused) return;
    const interval = setInterval(() => {
      setDirection(1);
      setIndex((prev) => (prev + 1) % total);
    }, 4500);
    return () => clearInterval(interval);
  }, [isMobile, total, isModalOpen, isPaused]);

  const handleNext = () => {
    if (safeIndex < total - 1) {
      setDirection(1);
      setIndex(safeIndex + 1);
    }
  };

  const handlePrev = () => {
    if (safeIndex > 0) {
      setDirection(-1);
      setIndex(safeIndex - 1);
    }
  };

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: { offset: { x: number; y: number }; velocity: { x: number; y: number } }) => {
    setTimeout(() => {
      isDraggingRef.current = false;
    }, 120);
    setIsPaused(false);

    const { offset, velocity } = info;
    const swipeDistanceThreshold = 40;
    const swipeVelocityThreshold = 350;

    // Swiped left (finger moved right to left) -> Next collection
    if ((offset.x < -swipeDistanceThreshold || velocity.x < -swipeVelocityThreshold) && offset.x < -15) {
      handleNext();
    }
    // Swiped right (finger moved left to right) -> Previous collection
    else if ((offset.x > swipeDistanceThreshold || velocity.x > swipeVelocityThreshold) && offset.x > 15) {
      handlePrev();
    }
  };

  const isEmpty = total === 0;

  return (
    <section id="gallery" className="bg-background py-32 md:py-44 border-t border-black/6">
      <div className="max-w-7xl mx-auto px-6 sm:px-10 lg:px-16">
        {/* Header */}
        <motion.div
          className="mb-16 md:mb-20 flex flex-col md:flex-row md:items-end justify-between gap-6"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.9, ease: "easeOut" }}
        >
          <div>
            <span className="text-[9px] uppercase tracking-[0.45em] text-foreground/40 font-medium">
              Archivo / 01
            </span>
            <h2 className="mt-3 font-serif font-light text-foreground text-[clamp(2.4rem,4.5vw,3.6rem)] leading-none">
              Trabajo Seleccionado
            </h2>
          </div>
          <div className="flex items-center gap-4">
            <div className="w-12 h-px bg-accent-gold" />
            <p className="text-[10px] uppercase tracking-[0.3em] text-foreground/50">
              Colecciones
            </p>
          </div>
        </motion.div>

        {/* Empty State */}
        {isEmpty && (
          <div className="py-24 text-center border border-black/10">
            <p className="text-[10px] uppercase tracking-widest text-gray-warm">
              Aún no hay colecciones para mostrar.
            </p>
          </div>
        )}

        {/* Desktop grid */}
        {!isMobile && !isEmpty && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 lg:gap-12">
            {validCollections.map((item) => (
              <CollectionCard
                key={item._id}
                item={item}
                onOpenStateChange={setIsModalOpen}
              />
            ))}
          </div>
        )}

        {/* Mobile carousel — only collections that have a cover image */}
        {isMobile && !isEmpty && (
          <div
            className="relative select-none"
            onTouchStart={() => setIsPaused(true)}
            onTouchEnd={() => setIsPaused(false)}
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
          >
            <div className="overflow-hidden">
              <AnimatePresence mode="wait" custom={direction} initial={false}>
                <motion.div
                  key={safeIndex}
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{
                    x: { type: "spring", stiffness: 320, damping: 32 },
                    opacity: { duration: 0.28, ease: "easeOut" },
                  }}
                  drag="x"
                  dragDirectionLock
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.25}
                  onDragStart={() => {
                    isDraggingRef.current = true;
                    setIsPaused(true);
                  }}
                  onDragEnd={handleDragEnd}
                  onClickCapture={(e) => {
                    if (isDraggingRef.current) {
                      e.stopPropagation();
                      e.preventDefault();
                    }
                  }}
                  style={{ touchAction: "pan-y" }}
                  className="touch-pan-y cursor-grab active:cursor-grabbing"
                >
                  <div className="max-w-[90vw] mx-auto pointer-events-auto">
                    <CollectionCard
                      item={validCollections[safeIndex]}
                      onOpenStateChange={setIsModalOpen}
                    />
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Pagination dots */}
            <div className="mt-8 flex justify-center gap-1">
              {validCollections.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    if (i !== safeIndex) {
                      setDirection(i > safeIndex ? 1 : -1);
                      setIndex(i);
                    }
                  }}
                  aria-label={`Colección ${i + 1} de ${total}`}
                  aria-current={safeIndex === i ? "true" : undefined}
                  className="py-3 px-1.5 flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-gold"
                >
                  <span
                    className={`block h-1 transition-all duration-300 ${
                      safeIndex === i ? "w-8 bg-foreground" : "w-2 bg-foreground/20"
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Bottom CTA */}
        {!isEmpty && (
          <motion.div
            className="mt-20 text-center"
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, ease: "easeOut" }}
          >
            <Link
              id="gallery-explore-all"
              href="/gallery"
              onClick={() => setIsNavigating(true)}
              className={`inline-flex items-center gap-3 px-8 py-4 border border-black/15 text-[10px] uppercase tracking-[0.35em] text-foreground hover:bg-foreground hover:text-background transition-all duration-400 ${
                isNavigating ? "opacity-75 pointer-events-none" : ""
              }`}
            >
              {isNavigating && (
                <LoadingSpinner size="xs" className="inline-flex mr-1" showBrandText={false} />
              )}
              <span>{isNavigating ? "Cargando galería..." : "Ver galería completa"}</span>
              {!isNavigating && <span className="text-accent-gold">→</span>}
            </Link>
          </motion.div>
        )}
      </div>
    </section>
  );
}

