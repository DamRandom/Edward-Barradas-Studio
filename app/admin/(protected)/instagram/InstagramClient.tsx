"use client";

import { useEffect, useState } from "react";
import SanityImage from "@/app/components/ui/SanityImage";
import type {
  AssetCleanupResult,
  ExistingSanityAsset,
} from "@/app/lib/admin/assets";
import {
  PERMANENT_INSTAGRAM_SLOTS,
  type AdminInstagramPost,
  type InstagramSlotsIntegrity,
} from "@/app/lib/admin/instagram";
import AssetPickerModal from "../collections/AssetPickerModal";

interface InstagramClientProps {
  initialPosts: AdminInstagramPost[];
  initialIntegrity: InstagramSlotsIntegrity;
}

function formatDate(iso?: string): string {
  if (!iso) return "Sin fecha";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("es-PE", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatCleanupNotice(cleanup?: AssetCleanupResult): string | null {
  if (!cleanup || cleanup.checked.length === 0) return null;
  const parts: string[] = [];
  if (cleanup.deleted.length > 0) {
    parts.push(`${cleanup.deleted.length} asset(s) sin uso eliminado(s)`);
  }
  if (cleanup.preserved.length > 0) {
    parts.push(`${cleanup.preserved.length} asset(s) compartido(s) preservado(s)`);
  }
  if (cleanup.failed.length > 0) {
    parts.push(`${cleanup.failed.length} limpieza(s) de asset fallaron`);
  }
  return parts.join(" · ");
}

export default function InstagramClient({
  initialPosts,
  initialIntegrity,
}: InstagramClientProps) {
  const [posts, setPosts] = useState<AdminInstagramPost[]>(initialPosts);
  const [integrity, setIntegrity] =
    useState<InstagramSlotsIntegrity>(initialIntegrity);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  // Replace slot modal state
  const [replacingPost, setReplacingPost] = useState<AdminInstagramPost | null>(
    null
  );
  const [replacingSlotNumber, setReplacingSlotNumber] = useState<number>(1);
  const [formTitle, setFormTitle] = useState("");
  const [formUrl, setFormUrl] = useState("");
  const [selectedAsset, setSelectedAsset] = useState<ExistingSanityAsset | null>(
    null
  );
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  useEffect(() => {
    if (!replacingPost) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isBusy && !isPickerOpen) {
        setReplacingPost(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [replacingPost, isBusy, isPickerOpen]);

  async function refreshSlots() {
    const res = await fetch("/api/admin/instagram", { cache: "no-store" });
    const data: {
      posts?: AdminInstagramPost[];
      integrity?: InstagramSlotsIntegrity;
    } = await res.json().catch(() => ({}));
    if (res.ok && data.posts) {
      setPosts(data.posts);
      if (data.integrity) setIntegrity(data.integrity);
    }
  }

  function openReplaceModal(post: AdminInstagramPost, slotNumber: number) {
    setErrorMessage(null);
    setReplacingPost(post);
    setReplacingSlotNumber(slotNumber);
    setFormTitle(post.title);
    setFormUrl(post.url);
    setSelectedAsset(null);
  }

  async function handleSubmitReplace(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isBusy || !replacingPost) return;

    setErrorMessage(null);
    setStatusMessage(null);
    setIsBusy(true);

    try {
      const payload: Record<string, unknown> = {
        _rev: replacingPost._rev,
        title: formTitle.trim(),
        url: formUrl.trim(),
      };
      if (selectedAsset) {
        payload.imageAssetId = selectedAsset._id;
      }

      const res = await fetch(`/api/admin/instagram/${replacingPost._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data: {
        error?: string;
        assetCleanup?: AssetCleanupResult;
      } = await res.json().catch(() => ({}));

      if (!res.ok) {
        setErrorMessage(
          data.error ?? "No fue posible sustituir el espacio de Instagram."
        );
        if (res.status === 409) await refreshSlots();
        setIsBusy(false);
        return;
      }

      await refreshSlots();
      setReplacingPost(null);
      const cleanupNote = formatCleanupNotice(data.assetCleanup);
      setStatusMessage(
        cleanupNote
          ? `Espacio #${replacingSlotNumber} sustituido y portada revalidada. ${cleanupNote}.`
          : `Espacio #${replacingSlotNumber} sustituido y portada revalidada.`
      );
    } catch {
      setErrorMessage("Error de conexión al sustituir el espacio.");
    } finally {
      setIsBusy(false);
    }
  }

  async function handleSwapOrder(indexA: number, indexB: number) {
    if (isBusy || indexB < 0 || indexB >= posts.length) return;
    const first = posts[indexA];
    const second = posts[indexB];

    setErrorMessage(null);
    setStatusMessage(null);
    setIsBusy(true);

    try {
      const res = await fetch("/api/admin/instagram/reorder", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          first: { id: first._id, _rev: first._rev },
          second: { id: second._id, _rev: second._rev },
        }),
      });

      const data: {
        posts?: AdminInstagramPost[];
        integrity?: InstagramSlotsIntegrity;
        error?: string;
      } = await res.json().catch(() => ({}));

      if (!res.ok) {
        setErrorMessage(data.error ?? "No fue posible reordenar los espacios.");
        if (res.status === 409) await refreshSlots();
        return;
      }

      if (data.posts) setPosts(data.posts);
      if (data.integrity) setIntegrity(data.integrity);
      setStatusMessage("Orden de los espacios actualizado y portada revalidada.");
    } catch {
      setErrorMessage("Error de conexión al reordenar los espacios.");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <header className="border-b border-black/10 pb-6">
        <p className="text-[10px] uppercase tracking-[0.35em] text-foreground/45">
          Social / IG
        </p>
        <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-light text-foreground">
          Diario de Instagram
        </h1>
        <p className="mt-2 text-xs text-foreground/60 max-w-2xl leading-relaxed">
          Espacio editorial permanente de {PERMANENT_INSTAGRAM_SLOTS} fotografías
          en la portada. Puedes sustituir la imagen, el título o el enlace de cada
          espacio y ajustar su orden.
        </p>
      </header>

      {!integrity.valid && integrity.error && (
        <div
          role="alert"
          className="border border-accent-wine/40 bg-accent-wine/10 px-4 py-3.5 text-xs text-accent-wine leading-relaxed"
        >
          <strong>Error de integridad:</strong> {integrity.error}
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="border border-accent-olive/35 bg-accent-olive/10 px-4 py-3 text-xs text-accent-olive"
        >
          {statusMessage}
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="border border-accent-wine/30 bg-accent-wine/5 px-4 py-3 text-xs text-accent-wine"
        >
          {errorMessage}
        </div>
      )}

      {posts.length === 0 ? (
        <div className="border border-dashed border-black/15 bg-[#faf7f2] p-12 text-center">
          <p className="text-xs uppercase tracking-[0.28em] text-foreground/50">
            No se encontraron espacios configurados en Sanity
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {posts.map((post, index) => {
            const slotNumber = index + 1;

            return (
              <article
                key={post._id}
                className="border border-black/10 bg-[#faf7f2] flex flex-col overflow-hidden"
              >
                <div className="relative aspect-square w-full bg-black/5 overflow-hidden border-b border-black/10">
                  {post.image?.url ? (
                    <SanityImage
                      image={post.image}
                      alt={post.title}
                      fill
                      quality={75}
                      sizes="(min-width: 1024px) 220px, (min-width: 640px) 45vw, 100vw"
                      className="object-cover"
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center text-xs text-foreground/40">
                      Sin imagen
                    </div>
                  )}

                  <span className="absolute top-2 left-2 px-2 py-0.5 text-[9px] uppercase tracking-[0.2em] bg-foreground text-accent-gold">
                    Espacio #{slotNumber}
                  </span>

                  {post.hasDraft && (
                    <span className="absolute bottom-2 left-2 bg-amber-900/90 text-amber-50 px-2 py-0.5 text-[8px] uppercase tracking-wider">
                      Borrador en Studio
                    </span>
                  )}
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div className="space-y-1">
                    <h2 className="font-serif text-lg font-light text-foreground truncate">
                      {post.title}
                    </h2>
                    <p className="text-[11px] text-foreground/50 whitespace-nowrap">
                      {formatDate(post.publishedAt ?? post._createdAt)}
                    </p>
                    <a
                      href={post.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-[11px] text-accent-gold hover:underline truncate"
                    >
                      {post.url}
                    </a>
                  </div>

                  <div className="pt-3 border-t border-black/10 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={index === 0 || isBusy}
                        onClick={() => handleSwapOrder(index, index - 1)}
                        className="border border-black/15 px-2.5 py-1.5 text-xs text-foreground/70 hover:text-foreground disabled:opacity-30"
                        title="Mover antes"
                        aria-label={`Mover espacio ${slotNumber} antes`}
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        disabled={index === posts.length - 1 || isBusy}
                        onClick={() => handleSwapOrder(index, index + 1)}
                        className="border border-black/15 px-2.5 py-1.5 text-xs text-foreground/70 hover:text-foreground disabled:opacity-30"
                        title="Mover después"
                        aria-label={`Mover espacio ${slotNumber} después`}
                      >
                        →
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openReplaceModal(post, slotNumber)}
                      className="flex-1 bg-foreground text-background py-1.5 px-3 text-[10px] uppercase tracking-[0.22em] hover:bg-foreground/90 disabled:opacity-50"
                    >
                      Sustituir
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Replace Slot Modal */}
      {replacingPost && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Sustituir Espacio #${replacingSlotNumber}`}
          onClick={() => !isBusy && setReplacingPost(null)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#faf7f2] border border-black/15 p-6 sm:p-8 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-[10px] uppercase tracking-[0.3em] text-foreground/45">
              Espacio #{replacingSlotNumber}
            </p>
            <h2 className="mt-1 font-serif text-2xl font-light text-foreground">
              Sustituir Publicación
            </h2>
            <p className="mt-1 text-xs text-foreground/60">
              Reemplaza la fotografía o el enlace de este espacio permanente. Si la
              imagen anterior no se usa en otro documento, se eliminará de Sanity.
            </p>

            <form onSubmit={handleSubmitReplace} className="mt-6 space-y-5">
              {/* Image preview & picker */}
              <div>
                <span className="block text-[10px] uppercase tracking-[0.26em] text-foreground/60 mb-2">
                  Fotografía del Espacio (Sanity Asset)
                </span>
                {selectedAsset || replacingPost.image?.url ? (
                  <div className="flex items-center gap-4 border border-black/15 bg-background p-3">
                    <div className="relative w-20 h-20 shrink-0 bg-black/5 overflow-hidden">
                      <SanityImage
                        image={
                          selectedAsset
                            ? {
                                url: selectedAsset.url,
                                lqip: selectedAsset.lqip,
                              }
                            : replacingPost.image
                        }
                        alt="Vista previa"
                        fill
                        sizes="80px"
                        className="object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-foreground truncate">
                        {selectedAsset
                          ? selectedAsset.originalFilename ?? selectedAsset._id
                          : "Fotografía actual"}
                      </p>
                      <button
                        type="button"
                        onClick={() => setIsPickerOpen(true)}
                        className="mt-1.5 text-[10px] uppercase tracking-[0.22em] text-accent-gold hover:underline"
                      >
                        Elegir o subir nueva imagen
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsPickerOpen(true)}
                    className="w-full border border-dashed border-black/25 bg-background py-5 text-[10px] uppercase tracking-[0.28em] text-foreground/60 hover:border-accent-gold hover:text-foreground transition-colors"
                  >
                    Elegir o subir imagen
                  </button>
                )}
              </div>

              <div>
                <label
                  htmlFor="ig-title"
                  className="block text-[10px] uppercase tracking-[0.26em] text-foreground/60 mb-2"
                >
                  Título interno (solo para identificar en el panel)
                </label>
                <input
                  id="ig-title"
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Ej. Retrato Editorial"
                  className="w-full bg-background border border-black/15 px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-accent-gold"
                />
              </div>

              <div>
                <label
                  htmlFor="ig-url"
                  className="block text-[10px] uppercase tracking-[0.26em] text-foreground/60 mb-2"
                >
                  URL del Post de Instagram
                </label>
                <input
                  id="ig-url"
                  type="url"
                  required
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  placeholder="https://www.instagram.com/p/..."
                  className="w-full bg-background border border-black/15 px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-accent-gold"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-black/10">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setReplacingPost(null)}
                  className="border border-black/15 px-4 py-2 text-[10px] uppercase tracking-[0.25em] text-foreground/70"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isBusy || !formTitle.trim() || !formUrl.trim()}
                  className="bg-foreground text-background px-5 py-2 text-[10px] uppercase tracking-[0.28em] hover:bg-foreground/90 disabled:opacity-50"
                >
                  {isBusy ? "Guardando..." : "Guardar sustitución"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <AssetPickerModal
        isOpen={isPickerOpen}
        title={`Seleccionar o subir imagen — Espacio #${replacingSlotNumber}`}
        selectedAssetId={
          selectedAsset?._id ?? replacingPost?.image?.asset?._ref
        }
        onSelect={(asset) => {
          setSelectedAsset(asset);
          setIsPickerOpen(false);
        }}
        onClose={() => setIsPickerOpen(false)}
      />
    </div>
  );
}
