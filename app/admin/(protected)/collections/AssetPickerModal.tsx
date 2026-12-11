"use client";

import { useEffect, useState } from "react";
import SanityImage from "@/app/components/ui/SanityImage";
import type { ExistingSanityAsset } from "@/app/lib/admin/assets";
import ImageUploaderPanel from "./ImageUploaderPanel";

interface AssetPickerModalProps {
  isOpen: boolean;
  title?: string;
  selectedAssetId?: string;
  onSelect: (asset: ExistingSanityAsset) => void;
  onClose: () => void;
}

export default function AssetPickerModal({
  isOpen,
  title = "Seleccionar imagen de Sanity",
  selectedAssetId,
  onSelect,
  onClose,
}: AssetPickerModalProps) {
  const [activeTab, setActiveTab] = useState<"library" | "upload">("library");
  const [search, setSearch] = useState("");
  const [assets, setAssets] = useState<ExistingSanityAsset[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || activeTab !== "library") return;
    let cancelled = false;

    async function loadAssets() {
      setIsLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ limit: "60" });
        if (search.trim()) params.set("search", search.trim());
        const res = await fetch(`/api/admin/assets?${params.toString()}`, {
          cache: "no-store",
        });
        const data: { assets?: ExistingSanityAsset[]; error?: string } = await res
          .json()
          .catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error ?? "No fue posible cargar las imágenes.");
        }
        if (!cancelled) {
          setAssets(data.assets ?? []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Error al cargar las imágenes."
          );
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    const timer = setTimeout(loadAssets, search ? 250 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, activeTab, search, reloadTick]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[85vh] flex flex-col bg-[#faf7f2] border border-black/15 shadow-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-black/10">
          <div>
            <p className="text-[9px] uppercase tracking-[0.3em] text-foreground/45">
              Sanity Assets
            </p>
            <h2 className="mt-1 font-serif text-xl font-light text-foreground">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border border-black/15 px-3 py-1.5 text-[10px] uppercase tracking-[0.25em] text-foreground/70 hover:text-foreground"
          >
            Cerrar ✕
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex border-b border-black/10 bg-background px-6 gap-6">
          <button
            type="button"
            onClick={() => setActiveTab("library")}
            className={`py-3 text-[10px] uppercase tracking-[0.28em] border-b-2 transition-colors ${
              activeTab === "library"
                ? "border-accent-gold text-foreground font-medium"
                : "border-transparent text-foreground/50 hover:text-foreground"
            }`}
          >
            Biblioteca existente
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("upload")}
            className={`py-3 text-[10px] uppercase tracking-[0.28em] border-b-2 transition-colors ${
              activeTab === "upload"
                ? "border-accent-gold text-foreground font-medium"
                : "border-transparent text-foreground/50 hover:text-foreground"
            }`}
          >
            Subir nueva imagen
          </button>
        </div>

        {activeTab === "library" ? (
          <>
            {/* Search */}
            <div className="px-6 py-3 border-b border-black/10 bg-background">
              <input
                type="text"
                aria-label="Buscar imagen por nombre de archivo o ID de asset"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nombre de archivo o ID de asset..."
                className="w-full bg-[#faf7f2] border border-black/15 px-3.5 py-2 text-sm text-foreground outline-none focus:border-accent-gold"
              />
            </div>

            {/* Grid */}
            <div className="flex-1 overflow-y-auto p-6">
              {error && (
                <div className="border border-accent-wine/30 bg-accent-wine/5 px-4 py-3 text-xs text-accent-wine mb-4">
                  {error}
                </div>
              )}

              {isLoading ? (
                <p className="py-12 text-center text-xs uppercase tracking-[0.28em] text-foreground/45">
                  Cargando imágenes...
                </p>
              ) : assets.length === 0 ? (
                <p className="py-12 text-center text-xs uppercase tracking-[0.25em] text-foreground/45">
                  No se encontraron imágenes existentes.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                  {assets.map((asset) => {
                    const isSelected = asset._id === selectedAssetId;
                    return (
                      <button
                        key={asset._id}
                        type="button"
                        onClick={() => onSelect(asset)}
                        className={`group text-left border transition-colors bg-background overflow-hidden ${
                          isSelected
                            ? "border-accent-gold ring-2 ring-accent-gold/40"
                            : "border-black/10 hover:border-accent-gold"
                        }`}
                      >
                        <div className="relative aspect-[4/5] w-full bg-black/5 overflow-hidden">
                          <SanityImage
                            image={{
                              url: asset.url,
                              lqip: asset.lqip,
                              width: asset.width,
                              height: asset.height,
                            }}
                            alt={asset.originalFilename ?? asset._id}
                            fill
                            quality={70}
                            sizes="(min-width: 768px) 220px, 45vw"
                            className="object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          />
                        </div>
                        <div className="p-2.5 space-y-1">
                          <p className="text-[11px] font-medium text-foreground truncate">
                            {asset.originalFilename ?? asset._id}
                          </p>
                          <div className="flex items-center justify-between text-[9px] uppercase tracking-wider text-foreground/45">
                            <span>
                              {asset.width && asset.height
                                ? `${asset.width}×${asset.height}`
                                : "Imagen"}
                            </span>
                            <span>
                              {asset.referenceCount}{" "}
                              {asset.referenceCount === 1 ? "uso" : "usos"}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 overflow-y-auto p-6">
            <ImageUploaderPanel
              multiple={false}
              actionLabel="Usar esta imagen"
              onAssetReady={() => setReloadTick((t) => t + 1)}
              onSelectUploadedAsset={(asset) => onSelect(asset)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
