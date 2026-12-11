"use client";

import { useEffect, useState } from "react";
import SanityImage from "@/app/components/ui/SanityImage";
import type {
  AssetCleanupResult,
  ExistingSanityAsset,
} from "@/app/lib/admin/assets";
import {
  PUBLIC_INSTAGRAM_DISPLAY_LIMIT,
  type AdminInstagramPost,
} from "@/app/lib/admin/instagram";
import AssetPickerModal from "../collections/AssetPickerModal";

interface InstagramClientProps {
  initialPosts: AdminInstagramPost[];
}

function formatDate(iso?: string): string {
  if (!iso) return "Sin fecha";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("es-PE", {
    year: "numeric",
    month: "short",
    day: "numeric",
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
}: InstagramClientProps) {
  const [posts, setPosts] = useState<AdminInstagramPost[]>(initialPosts);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  // Create / Edit modal state
  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editingPost, setEditingPost] = useState<AdminInstagramPost | null>(null);
  const [formTitle, setFormTitle] = useState("");
  const [formUrl, setFormUrl] = useState("");
  const [formDate, setFormDate] = useState("");
  const [formActive, setFormActive] = useState(true);
  const [selectedAsset, setSelectedAsset] = useState<ExistingSanityAsset | null>(
    null
  );
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<AdminInstagramPost | null>(
    null
  );

  useEffect(() => {
    if (!modalMode && !deleteTarget) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || isBusy || isPickerOpen) return;
      if (deleteTarget) setDeleteTarget(null);
      else if (modalMode) setModalMode(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [modalMode, deleteTarget, isBusy, isPickerOpen]);

  async function refreshPosts() {
    const res = await fetch("/api/admin/instagram", { cache: "no-store" });
    const data: { posts?: AdminInstagramPost[] } = await res
      .json()
      .catch(() => ({}));
    if (res.ok && data.posts) {
      setPosts(data.posts);
    }
  }

  function openCreateModal() {
    setErrorMessage(null);
    setModalMode("create");
    setEditingPost(null);
    setFormTitle("");
    setFormUrl("");
    setFormDate(new Date().toISOString().substring(0, 10));
    setFormActive(true);
    setSelectedAsset(null);
  }

  function openEditModal(post: AdminInstagramPost) {
    setErrorMessage(null);
    setModalMode("edit");
    setEditingPost(post);
    setFormTitle(post.title);
    setFormUrl(post.url);
    setFormDate((post.publishedAt ?? post._createdAt).substring(0, 10));
    setFormActive(post.isActive);
    setSelectedAsset(null);
  }

  async function handleSubmitForm(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isBusy) return;

    setErrorMessage(null);
    setStatusMessage(null);
    setIsBusy(true);

    try {
      const publishedAt = formDate
        ? new Date(`${formDate}T12:00:00.000Z`).toISOString()
        : undefined;

      if (modalMode === "create") {
        if (!selectedAsset) {
          setErrorMessage("Debes seleccionar o subir una imagen.");
          setIsBusy(false);
          return;
        }

        const res = await fetch("/api/admin/instagram", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: formTitle.trim(),
            imageAssetId: selectedAsset._id,
            url: formUrl.trim(),
            publishedAt,
            isActive: formActive,
          }),
        });

        const data: { error?: string } = await res.json().catch(() => ({}));
        if (!res.ok) {
          setErrorMessage(data.error ?? "No fue posible crear la publicación.");
          setIsBusy(false);
          return;
        }

        await refreshPosts();
        setModalMode(null);
        setStatusMessage(
          "Publicación de Instagram creada y página principal revalidada."
        );
      } else if (modalMode === "edit" && editingPost) {
        const payload: Record<string, unknown> = {
          _rev: editingPost._rev,
          title: formTitle.trim(),
          url: formUrl.trim(),
          publishedAt,
          isActive: formActive,
        };
        if (selectedAsset) {
          payload.imageAssetId = selectedAsset._id;
        }

        const res = await fetch(`/api/admin/instagram/${editingPost._id}`, {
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
            data.error ?? "No fue posible actualizar la publicación."
          );
          if (res.status === 409) await refreshPosts();
          setIsBusy(false);
          return;
        }

        await refreshPosts();
        setModalMode(null);
        const cleanupNote = formatCleanupNotice(data.assetCleanup);
        setStatusMessage(
          cleanupNote
            ? `Publicación actualizada y portada revalidada. ${cleanupNote}.`
            : "Publicación actualizada y portada revalidada."
        );
      }
    } catch {
      setErrorMessage("Error de conexión al guardar la publicación.");
    } finally {
      setIsBusy(false);
    }
  }

  async function handleToggleActive(post: AdminInstagramPost) {
    if (isBusy) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setIsBusy(true);

    try {
      const res = await fetch(`/api/admin/instagram/${post._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          _rev: post._rev,
          isActive: !post.isActive,
        }),
      });
      const data: { error?: string } = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMessage(data.error ?? "No fue posible cambiar el estado.");
        if (res.status === 409) await refreshPosts();
        return;
      }
      await refreshPosts();
      setStatusMessage(
        !post.isActive
          ? `Publicación "${post.title}" activada en la portada.`
          : `Publicación "${post.title}" ocultada de la portada.`
      );
    } catch {
      setErrorMessage("Error de conexión al cambiar el estado.");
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

      const data: { posts?: AdminInstagramPost[]; error?: string } = await res
        .json()
        .catch(() => ({}));

      if (!res.ok) {
        setErrorMessage(data.error ?? "No fue posible reordenar.");
        if (res.status === 409) await refreshPosts();
        return;
      }

      if (data.posts) setPosts(data.posts);
      setStatusMessage("Orden de publicaciones actualizado y portada revalidada.");
    } catch {
      setErrorMessage("Error de conexión al reordenar.");
    } finally {
      setIsBusy(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || isBusy) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setIsBusy(true);

    try {
      const res = await fetch(`/api/admin/instagram/${deleteTarget._id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ _rev: deleteTarget._rev }),
      });

      const data: {
        error?: string;
        assetCleanup?: AssetCleanupResult;
      } = await res.json().catch(() => ({}));

      if (!res.ok) {
        setErrorMessage(data.error ?? "No fue posible eliminar la publicación.");
        if (res.status === 409) await refreshPosts();
        setDeleteTarget(null);
        return;
      }

      await refreshPosts();
      const cleanupNote = formatCleanupNotice(data.assetCleanup);
      setStatusMessage(
        cleanupNote
          ? `Publicación "${deleteTarget.title}" eliminada. ${cleanupNote}.`
          : `Publicación "${deleteTarget.title}" eliminada correctamente.`
      );
      setDeleteTarget(null);
    } catch {
      setErrorMessage("Error de conexión al eliminar la publicación.");
    } finally {
      setIsBusy(false);
    }
  }

  const activePosts = posts.filter((p) => p.isActive);
  let activeRankCounter = 0;

  return (
    <div className="space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-black/10 pb-6">
        <div>
          <p className="text-[10px] uppercase tracking-[0.35em] text-foreground/45">
            Social / IG
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-light text-foreground">
            Diario de Instagram
          </h1>
          <p className="mt-2 text-xs text-foreground/60">
            {activePosts.length} activas de {posts.length} totales · La portada
            muestra las primeras{" "}
            <strong>{PUBLIC_INSTAGRAM_DISPLAY_LIMIT}</strong> publicaciones
            activas (ordenadas por fecha descendente).
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="bg-foreground text-background px-5 py-3 text-[10px] uppercase tracking-[0.3em] hover:bg-foreground/90 transition-colors self-start sm:self-auto"
        >
          + Nueva Publicación
        </button>
      </header>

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
            Aún no hay publicaciones de Instagram configuradas
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-4 border border-black/20 px-5 py-2 text-[10px] uppercase tracking-[0.28em] text-foreground hover:bg-foreground hover:text-background transition-colors"
          >
            Agregar primera publicación
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {posts.map((post, index) => {
            const activeRank = post.isActive ? ++activeRankCounter : null;
            const visibleOnHome =
              activeRank !== null && activeRank <= PUBLIC_INSTAGRAM_DISPLAY_LIMIT;

            return (
              <article
                key={post._id}
                className={`border bg-[#faf7f2] flex flex-col overflow-hidden ${
                  post.isActive ? "border-black/10" : "border-black/10 opacity-75"
                }`}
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

                  <span
                    className={`absolute top-2 left-2 px-2 py-0.5 text-[9px] uppercase tracking-[0.2em] ${
                      visibleOnHome
                        ? "bg-foreground text-accent-gold"
                        : post.isActive
                        ? "bg-amber-900/90 text-amber-50"
                        : "bg-background/90 text-foreground/60 border border-black/15"
                    }`}
                  >
                    {visibleOnHome
                      ? `#${activeRank} En inicio`
                      : post.isActive
                      ? `#${activeRank} (>8)`
                      : "Oculto"}
                  </span>

                  {post.hasDraft && (
                    <span className="absolute bottom-2 left-2 bg-amber-900/90 text-amber-50 px-2 py-0.5 text-[8px] uppercase tracking-wider">
                      Borrador en Studio
                    </span>
                  )}
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-serif text-lg font-light text-foreground truncate">
                        {post.title}
                      </h2>
                      <span className="text-[9px] uppercase tracking-wider text-foreground/45 shrink-0">
                        {formatDate(post.publishedAt ?? post._createdAt)}
                      </span>
                    </div>
                    <a
                      href={post.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-[11px] text-accent-gold hover:underline truncate"
                    >
                      {post.url}
                    </a>
                  </div>

                  <div className="pt-3 border-t border-black/10 space-y-2">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={index === 0 || isBusy}
                          onClick={() => handleSwapOrder(index, index - 1)}
                          className="border border-black/15 px-2 py-1 text-xs text-foreground/70 hover:text-foreground disabled:opacity-30"
                          title="Mover antes"
                          aria-label="Mover antes"
                        >
                          ←
                        </button>
                        <button
                          type="button"
                          disabled={index === posts.length - 1 || isBusy}
                          onClick={() => handleSwapOrder(index, index + 1)}
                          className="border border-black/15 px-2 py-1 text-xs text-foreground/70 hover:text-foreground disabled:opacity-30"
                          title="Mover después"
                          aria-label="Mover después"
                        >
                          →
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleActive(post)}
                        className="border border-black/15 px-2.5 py-1 text-[9px] uppercase tracking-[0.2em] text-foreground/75 hover:bg-foreground hover:text-background transition-colors disabled:opacity-50"
                      >
                        {post.isActive ? "Ocultar" : "Activar"}
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openEditModal(post)}
                        className="flex-1 bg-foreground text-background py-1.5 px-2 text-[9px] uppercase tracking-[0.22em] hover:bg-foreground/90 disabled:opacity-50"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setDeleteTarget(post)}
                        className="border border-accent-wine/30 py-1.5 px-2.5 text-[9px] uppercase tracking-[0.2em] text-accent-wine hover:bg-accent-wine hover:text-white transition-colors disabled:opacity-50"
                      >
                        Eliminar
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalMode && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={
            modalMode === "create"
              ? "Nueva publicación de Instagram"
              : "Editar publicación de Instagram"
          }
          onClick={() => !isBusy && setModalMode(null)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#faf7f2] border border-black/15 p-6 sm:p-8 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-serif text-2xl font-light text-foreground">
              {modalMode === "create"
                ? "Nueva Publicación de Instagram"
                : "Editar Publicación"}
            </h2>
            <p className="mt-1 text-xs text-foreground/60">
              Cada tarjeta muestra la imagen almacenada en Sanity y enlaza a la URL de
              Instagram.
            </p>

            <form onSubmit={handleSubmitForm} className="mt-6 space-y-5">
              {/* Image preview & picker */}
              <div>
                <span className="block text-[10px] uppercase tracking-[0.26em] text-foreground/60 mb-2">
                  Imagen del Post (Sanity Asset)
                </span>
                {selectedAsset || editingPost?.image?.url ? (
                  <div className="flex items-center gap-4 border border-black/15 bg-background p-3">
                    <div className="relative w-20 h-20 shrink-0 bg-black/5 overflow-hidden">
                      <SanityImage
                        image={
                          selectedAsset
                            ? {
                                url: selectedAsset.url,
                                lqip: selectedAsset.lqip,
                              }
                            : editingPost?.image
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
                          : "Imagen actual"}
                      </p>
                      <button
                        type="button"
                        onClick={() => setIsPickerOpen(true)}
                        className="mt-1.5 text-[10px] uppercase tracking-[0.22em] text-accent-gold hover:underline"
                      >
                        Cambiar o subir imagen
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
                  placeholder="Ej. Retrato Editorial #9"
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div>
                  <label
                    htmlFor="ig-date"
                    className="block text-[10px] uppercase tracking-[0.26em] text-foreground/60 mb-2"
                  >
                    Fecha de publicación (orden)
                  </label>
                  <input
                    id="ig-date"
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full bg-background border border-black/15 px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-accent-gold"
                  />
                </div>

                <label className="flex items-center gap-2.5 pt-5 cursor-pointer text-xs text-foreground/80">
                  <input
                    type="checkbox"
                    checked={formActive}
                    onChange={(e) => setFormActive(e.target.checked)}
                    className="accent-foreground w-4 h-4"
                  />
                  <span>Mostrar en la portada</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-black/10">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setModalMode(null)}
                  className="border border-black/15 px-4 py-2 text-[10px] uppercase tracking-[0.25em] text-foreground/70"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={
                    isBusy ||
                    !formTitle.trim() ||
                    !formUrl.trim() ||
                    (modalMode === "create" && !selectedAsset)
                  }
                  className="bg-foreground text-background px-5 py-2 text-[10px] uppercase tracking-[0.28em] hover:bg-foreground/90 disabled:opacity-50"
                >
                  {isBusy
                    ? "Guardando..."
                    : modalMode === "create"
                    ? "Crear publicación"
                    : "Guardar cambios"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Eliminar publicación de Instagram"
          onClick={() => !isBusy && setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-md bg-[#faf7f2] border border-black/15 p-6 shadow-lg space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-serif text-2xl font-light text-foreground">
              Eliminar publicación
            </h2>
            <p className="text-sm text-foreground/75 leading-relaxed">
              ¿Seguro que deseas eliminar{" "}
              <strong className="text-foreground">{deleteTarget.title}</strong>? Si su
              imagen no está referenciada en otros documentos, el asset también se
              eliminará permanentemente de Sanity.
            </p>
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-black/10">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setDeleteTarget(null)}
                className="border border-black/15 px-4 py-2 text-[10px] uppercase tracking-[0.25em] text-foreground/70"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={handleConfirmDelete}
                className="bg-accent-wine text-white px-5 py-2 text-[10px] uppercase tracking-[0.26em] hover:opacity-90 disabled:opacity-50"
              >
                {isBusy ? "Eliminando..." : "Confirmar eliminación"}
              </button>
            </div>
          </div>
        </div>
      )}

      <AssetPickerModal
        isOpen={isPickerOpen}
        title="Seleccionar o subir imagen de Instagram"
        selectedAssetId={
          selectedAsset?._id ?? editingPost?.image?.asset?._ref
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
