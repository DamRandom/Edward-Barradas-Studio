"use client";

import { useState, useMemo } from "react";
import LoadingSpinner from "@/app/components/ui/LoadingSpinner";
import SanityImage from "@/app/components/ui/SanityImage";
import { getSanityImageDimensions } from "@/sanity/lib/image";
import type { FeedItem } from "@/app/types";

interface MasonryCardProps {
  item: FeedItem;
  onClick: () => void;
}

export default function MasonryCard({ item, onClick }: MasonryCardProps) {
  const [liked, setLiked] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isImageLoaded, setIsImageLoaded] = useState(false);

  // Deterministic initial like count to avoid SSR hydration mismatches
  const initialLikes = useMemo(() => {
    if (!item.id) return 8;
    let hash = 0;
    for (let i = 0; i < item.id.length; i++) {
      hash = (hash << 5) - hash + item.id.charCodeAt(i);
      hash |= 0;
    }
    return (Math.abs(hash) % 14) + 3;
  }, [item.id]);

  const [likeCount, setLikeCount] = useState(initialLikes);

  const toggleLike = (e: React.MouseEvent) => {
    e.stopPropagation();
    setLiked((prev) => {
      setLikeCount((c) => (prev ? c - 1 : c + 1));
      return !prev;
    });
  };

  const handleShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (navigator.share) {
        await navigator.share({ title: item.title, url: item.url });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(item.url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(item.url).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    }
  };

  const { width: imgWidth, height: imgHeight } = getSanityImageDimensions(item.image);

  return (
    <article
      role="button"
      tabIndex={0}
      aria-label={`Abrir fotografía de ${item.title}`}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
      className="break-inside-avoid mb-3 sm:mb-4 group relative bg-background border border-black/[0.06] overflow-hidden cursor-pointer transition-all duration-500 hover:border-black/20 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-gold"
    >
      {/* Photo — intrinsic aspect ratio from Sanity metadata prevents layout shift */}
      <div
        className="relative w-full overflow-hidden bg-black/5"
        style={{ aspectRatio: `${imgWidth} / ${imgHeight}` }}
      >
        {!isImageLoaded && !item.image?.lqip && (
          <div className="absolute inset-0 z-5 flex items-center justify-center bg-black/[0.03]">
            <LoadingSpinner size="sm" />
          </div>
        )}
        <SanityImage
          image={item.image ?? item.url}
          alt={item.title}
          width={imgWidth}
          height={imgHeight}
          quality={80}
          className={`w-full h-full object-cover transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.02] ${
            isImageLoaded || item.image?.lqip ? "opacity-100" : "opacity-0"
          }`}
          sizes="(min-width: 1280px) 25vw, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          loading="lazy"
          onLoad={() => setIsImageLoaded(true)}
          onError={() => setIsImageLoaded(true)}
        />

        {/* Quick actions on hover */}
        <div className="absolute top-3 right-3 z-10 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-400 flex items-center gap-2">
          <button
            type="button"
            onClick={handleShare}
            className="p-2 bg-background/90 text-foreground text-xs rounded-full shadow-md hover:bg-foreground hover:text-background transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-gold"
            title={copied ? "¡Copiado!" : "Compartir fotografía"}
            aria-label={copied ? "Enlace copiado" : "Compartir fotografía"}
          >
            {copied ? "✓" : "↗"}
          </button>
        </div>
      </div>

      {/* Info & actions */}
      <div className="px-3 py-2.5 flex flex-col gap-1.5 bg-background">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-serif text-sm font-normal text-foreground group-hover:text-accent-gold transition-colors duration-300">
            {item.title}
          </h3>
          <button
            type="button"
            onClick={toggleLike}
            className={`flex items-center gap-1 text-[10px] tracking-wider transition-colors duration-300 ${
              liked ? "text-red-500 font-medium" : "text-foreground/40 hover:text-foreground"
            }`}
            aria-label={liked ? "Quitar me gusta" : "Me gusta"}
            aria-pressed={liked}
          >
            <span>{liked ? "♥" : "♡"}</span>
            <span>{likeCount}</span>
          </button>
        </div>

        <div className="flex items-center justify-between text-[9px] uppercase tracking-wider text-foreground/40">
          <span>{item.date ?? "Monografía"}</span>
          {item.tags && item.tags.length > 0 && (
            <div className="flex items-center gap-1 overflow-hidden">
              {item.tags.slice(0, 2).map((tag) => (
                <span key={tag} className="hover:text-foreground transition-colors">
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
