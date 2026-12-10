"use client";

import Link from "next/link";
import { useState } from "react";
import SanityImage from "@/app/components/ui/SanityImage";
import type {
  AssetCleanupResult,
  ExistingSanityAsset,
} from "@/app/lib/admin/assets";
import type { AdminCollectionSummary } from "@/app/lib/admin/collections";
import AssetPickerModal from "./AssetPickerModal";

interface CollectionsClientProps {
  initialCollections: AdminCollectionSummary[];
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
    parts.push(
      `${cleanup.deleted.length} asset(s) sin referencias eliminado(s) permanentemente`
    );
  }
  if (cleanup.preserved.length > 0) {
    parts.push(`${cleanup.preserved.length} asset(s) compartido(s) preservado(s)`);
  }
  if (cleanup.failed.length > 0) {
    parts.push(
      `${cleanup.failed.length} limpieza(s) de asset fallaron (el documento sí se actualizó)`
    );
  }
  return parts.join(" · ");
}

export default function CollectionsClient({
  initialCollections,
}: CollectionsClientProps) {
  const [collections, setCollections] =
    useState<AdminCollectionSummary[]>(initialCollections);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Create modal state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDate, setNewDate] = useState(() =>
    new Date().toISOString().substring(0, 10)
  );
  const [selectedCover, setSelectedCover] =
    useState<ExistingSanityAsset | null>(null);
  const [isAssetPickerOpen, setIsAssetPickerOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] =
    useState<AdminCollectionSummary | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  async function refreshCollections() {
    const res = await fetch("/api/admin/collections", { cache: "no-store" });
    const data: { collections?: AdminCollectionSummary[] } = await res
      .json()
      .catch(() => ({}));
    if (res.ok && data.collections) {
      setCollections(data.collections);
    }
  }

  async function handleCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!newName.trim() || !selectedCover || isCreating) return;

    setErrorMessage(null);
    setStatusMessage(null);
    setIsCreating(true);

    try {
      const publishedAt = newDate
        ? new Date(`${newDate}T12:00:00.000Z`).toISOString()
        : undefined;

      const res = await fetch("/api/admin/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          coverAssetId: selectedCover._id,
          publishedAt,
        }),
      });

      const data: { error?: string } = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMessage(data.error ?? "No fue posible crear la colección.");
        setIsCreating(false);
        return;
      }

      await refreshCollections();
      setIsCreateOpen(false);
      setNewName("");
      setSelectedCover(null);
      setStatusMessage("Colección creada correctamente y caché revalidada.");
    } catch {
      setErrorMessage("Error de conexión al crear la colección.");
    } finally {
      setIsCreating(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || isDeleting) return;

    setErrorMessage(null);
    setStatusMessage(null);
    setIsDeleting(true);

    try {
      const res = await fetch(`/api/admin/collections/${deleteTarget._id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ _rev: deleteTarget._rev }),
      });

      const data: {
        error?: string;
        assetCleanup?: AssetCleanupResult;
      } = await res.json().catch(() => ({}));

      if (!res.ok) {
        setErrorMessage(data.error ?? "No fue posible eliminar la colección.");
        if (res.status === 409) {
          await refreshCollections();
        }
        setDeleteTarget(null);
        setIsDeleting(false);
        return;
      }

      await refreshCollections();
      const cleanupNote = formatCleanupNotice(data.assetCleanup);
      setStatusMessage(
        cleanupNote
          ? `Colección "${deleteTarget.name}" eliminada. ${cleanupNote}.`
          : `Colección "${deleteTarget.name}" eliminada correctamente.`
      );
      setDeleteTarget(null);
    } catch {
      setErrorMessage("Error de conexión al eliminar la colección.");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-black/10 pb-6">
        <div>
          <p className="text-[10px] uppercase tracking-[0.35em] text-foreground/45">
            Gestión de Contenido
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-light text-foreground">
            Colecciones
          </h1>
          <p className="mt-2 text-xs text-foreground/60">
            {collections.length}{" "}
            {collections.length === 1 ? "colección publicada" : "colecciones publicadas"}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setErrorMessage(null);
            setIsCreateOpen(true);
          }}
          className="bg-foreground text-background px-5 py-3 text-[10px] uppercase tracking-[0.3em] hover:bg-foreground/90 transition-colors self-start sm:self-auto"
        >
          + Nueva Colección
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

      {/* Empty State */}
      {collections.length === 0 ? (
        <div className="border border-dashed border-black/15 bg-[#faf7f2] p-12 text-center">
          <p className="text-xs uppercase tracking-[0.28em] text-foreground/50">
            Aún no hay colecciones publicadas
          </p>
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="mt-4 border border-black/20 px-5 py-2 text-[10px] uppercase tracking-[0.28em] text-foreground hover:bg-foreground hover:text-background transition-colors"
          >
            Crear primera colección
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {collections.map((col) => (
            <article
              key={col._id}
              className="border border-black/10 bg-[#faf7f2] flex flex-col overflow-hidden"
            >
              <div className="relative aspect-[4/3] w-full bg-black/5 overflow-hidden">
                {col.coverImage?.url ? (
                  <SanityImage
                    image={col.coverImage}
                    alt={col.name}
                    fill
                    quality={75}
                    sizes="(min-width: 1024px) 300px, (min-width: 768px) 45vw, 100vw"
                    className="object-cover"
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-[10px] uppercase tracking-widest text-foreground/40">
                    Sin portada
                  </div>
                )}

                {col.isMyChoice && (
                  <span className="absolute top-2.5 left-2.5 bg-foreground text-accent-gold px-2.5 py-1 text-[9px] uppercase tracking-[0.22em] font-medium">
                    Fijada en Inicio · Slot 3
                  </span>
                )}

                {col.hasDraft && (
                  <span className="absolute bottom-2.5 left-2.5 bg-amber-900/90 text-amber-50 px-2.5 py-1 text-[9px] uppercase tracking-[0.2em]">
                    Borrador pendiente en Studio
                  </span>
                )}
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                <div>
                  <h2 className="font-serif text-xl font-light text-foreground">
                    {col.name}
                  </h2>
                  <div className="mt-2 flex items-center justify-between text-[10px] uppercase tracking-[0.22em] text-foreground/50">
                    <span>
                      {col.photoCount} {col.photoCount === 1 ? "foto" : "fotos"}
                    </span>
                    <span>{formatDate(col.publishedAt ?? col._createdAt)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-black/10">
                  <Link
                    href={`/admin/collections/${col._id}`}
                    className="flex-1 text-center bg-foreground text-background py-2 px-3 text-[10px] uppercase tracking-[0.25em] hover:bg-foreground/90 transition-colors"
                  >
                    Gestionar
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(col)}
                    className="border border-accent-wine/30 px-3 py-2 text-[10px] uppercase tracking-[0.22em] text-accent-wine hover:bg-accent-wine hover:text-white transition-colors"
                  >
                    Eliminar
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Create Collection Modal */}
      {isCreateOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Nueva Colección"
          onClick={() => !isCreating && setIsCreateOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-[#faf7f2] border border-black/15 p-6 sm:p-8 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-serif text-2xl font-light text-foreground">
              Nueva Colección
            </h2>
            <p className="mt-1 text-xs text-foreground/60">
              Selecciona una portada existente en Sanity. Podrás agregar y ordenar
              fotografías inmediatamente después.
            </p>

            <form onSubmit={handleCreate} className="mt-6 space-y-5">
              <div>
                <label
                  htmlFor="new-collection-name"
                  className="block text-[10px] uppercase tracking-[0.26em] text-foreground/60 mb-2"
                >
                  Nombre
                </label>
                <input
                  id="new-collection-name"
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ej. EDITORIAL LIMA"
                  className="w-full bg-background border border-black/15 px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-accent-gold"
                />
              </div>

              <div>
                <label
                  htmlFor="new-collection-date"
                  className="block text-[10px] uppercase tracking-[0.26em] text-foreground/60 mb-2"
                >
                  Fecha de publicación
                </label>
                <input
                  id="new-collection-date"
                  type="date"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="w-full bg-background border border-black/15 px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-accent-gold"
                />
              </div>

              <div>
                <span className="block text-[10px] uppercase tracking-[0.26em] text-foreground/60 mb-2">
                  Imagen de portada (Asset existente)
                </span>
                {selectedCover ? (
                  <div className="flex items-center gap-4 border border-black/15 bg-background p-3">
                    <div className="relative w-16 h-16 shrink-0 bg-black/5 overflow-hidden">
                      <SanityImage
                        image={{
                          url: selectedCover.url,
                          lqip: selectedCover.lqip,
                        }}
                        alt={selectedCover.originalFilename ?? selectedCover._id}
                        fill
                        sizes="64px"
                        className="object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-foreground truncate">
                        {selectedCover.originalFilename ?? selectedCover._id}
                      </p>
                      <button
                        type="button"
                        onClick={() => setIsAssetPickerOpen(true)}
                        className="mt-1 text-[10px] uppercase tracking-[0.22em] text-accent-gold hover:underline"
                      >
                        Cambiar imagen
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsAssetPickerOpen(true)}
                    className="w-full border border-dashed border-black/25 bg-background py-5 text-[10px] uppercase tracking-[0.28em] text-foreground/60 hover:border-accent-gold hover:text-foreground transition-colors"
                  >
                    Elegir portada de Sanity
                  </button>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-black/10">
                <button
                  type="button"
                  disabled={isCreating}
                  onClick={() => setIsCreateOpen(false)}
                  className="border border-black/15 px-4 py-2.5 text-[10px] uppercase tracking-[0.25em] text-foreground/70"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isCreating || !newName.trim() || !selectedCover}
                  className="bg-foreground text-background px-5 py-2.5 text-[10px] uppercase tracking-[0.28em] hover:bg-foreground/90 disabled:opacity-50"
                >
                  {isCreating ? "Creando..." : "Crear colección"}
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
          aria-label="Confirmar eliminación"
          onClick={() => !isDeleting && setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-md bg-[#faf7f2] border border-black/15 p-6 sm:p-7 shadow-lg space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-serif text-2xl font-light text-foreground">
              Eliminar colección
            </h2>

            {deleteTarget.isMyChoice && (
              <div className="border border-accent-wine/40 bg-accent-wine/10 p-3.5 text-xs text-accent-wine leading-relaxed">
                <strong>Atención — Colección especial fijada:</strong>{" "}
                &ldquo;{deleteTarget.name}&rdquo; está fijada como la tercera tarjeta en
                la página principal. Eliminarla cambiará el inicio al modo automático de
                las 3 colecciones más recientes.
              </div>
            )}

            <p className="text-sm text-foreground/75 leading-relaxed">
              ¿Seguro que deseas eliminar{" "}
              <strong className="text-foreground">{deleteTarget.name}</strong>? Esta
              acción eliminará permanentemente cualquier imagen de esta colección que no
              esté referenciada en otros documentos.
            </p>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-black/10">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="border border-black/15 px-4 py-2 text-[10px] uppercase tracking-[0.25em] text-foreground/70"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="bg-accent-wine text-white px-5 py-2 text-[10px] uppercase tracking-[0.28em] hover:opacity-90 disabled:opacity-50"
              >
                {isDeleting ? "Eliminando..." : "Confirmar eliminación"}
              </button>
            </div>
          </div>
        </div>
      )}

      <AssetPickerModal
        isOpen={isAssetPickerOpen}
        title="Seleccionar portada de colección"
        selectedAssetId={selectedCover?._id}
        onSelect={(asset) => {
          setSelectedCover(asset);
          setIsAssetPickerOpen(false);
        }}
        onClose={() => setIsAssetPickerOpen(false)}
      />
    </div>
  );
}
