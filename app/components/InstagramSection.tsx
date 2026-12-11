"use client";

import { motion } from "framer-motion";
import { useState } from "react";
import LoadingSpinner from "./ui/LoadingSpinner";
import SanityImage from "./ui/SanityImage";
import type { InstagramPost } from "@/app/types";

interface InstagramSectionProps {
  posts: InstagramPost[];
}

export default function InstagramSection({ posts }: InstagramSectionProps) {
  if (!posts || posts.length === 0) return null;

  return (
    <section className="py-24 md:py-36 bg-background border-t border-black/6">
      <div className="max-w-7xl mx-auto px-6 sm:px-10 lg:px-16">
        <motion.div
          className="mb-12 md:mb-16 flex flex-col md:flex-row md:items-end justify-between gap-6"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.9, ease: "easeOut" }}
        >
          <div>
            <span className="text-[9px] uppercase tracking-[0.45em] text-foreground/40 font-medium block mb-3">
              Social / IG
            </span>
            <h2 className="font-serif font-light text-[clamp(2.4rem,4.5vw,3.6rem)] text-foreground leading-none">
              Diario de Instagram
            </h2>
          </div>
          <div className="flex items-center gap-4">
            <div className="w-12 h-px bg-accent-gold" />
            <a
              href="https://instagram.com/fragmentsofed"
              target="_blank"
              rel="noreferrer"
              className="text-[10px] uppercase tracking-[0.3em] text-foreground/50 hover:text-foreground transition-colors"
            >
              @fragmentsofed
            </a>
          </div>
        </motion.div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6 lg:gap-8">
          {posts.map((post, i) => (
            <InstagramCard key={post._id} post={post} index={i} />
          ))}
        </div>
      </div>
    </section>
  );
}

function InstagramCard({ post, index }: { post: InstagramPost; index: number }) {
  const [loaded, setLoaded] = useState(false);

  return (
    <motion.a
      href={post.url}
      target="_blank"
      rel="noreferrer"
      className="group block"
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.7, delay: index * 0.1, ease: "easeOut" }}
    >
      <div className="relative w-full aspect-square overflow-hidden bg-foreground/5 mb-3">
        {!loaded && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/[0.03]">
            <LoadingSpinner size="sm" />
          </div>
        )}
        <SanityImage
          image={post.image}
          alt="Publicación de Instagram de Edward Barradas"
          fill
          quality={80}
          sizes="(min-width: 768px) 25vw, 50vw"
          className={`object-cover transition-all duration-1000 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.02] ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
          onLoad={() => setLoaded(true)}
          onError={() => setLoaded(true)}
        />
      </div>
    </motion.a>
  );
}
