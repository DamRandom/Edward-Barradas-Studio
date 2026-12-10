"use client";

import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import SanityImage from "@/app/components/ui/SanityImage";
import type {
  AssetCleanupResult,
  ExistingSanityAsset,
} from "@/app/lib/admin/assets";
import type {
  AdminCollectionDetail,
  AdminCollectionPhoto,
} from "@/app/lib/admin/collections";
import AssetPickerModal from "../AssetPickerModal";
import ImageUploaderPanel from "../ImageUploaderPanel";

interface CollectionDetailClientProps {
  initialCollection: AdminCollectionDetail;
}

type AssetPickerMode =
  | { type: "cover" }
  | { type: "add-photo" }
  | { type: "replace-photo"; photoKey: string };

function formatCleanupNotice(cleanup?: AssetCleanupResult): string | null {
  if (!cleanup || cleanup.checked.length === 0) return null;
  const parts: string[] = [];
  if (cleanup.deleted.length > 0) {
    parts.push(`${cleanup.deleted.length} asset(s) sin uso eliminado(s) permanentemente`);
  }
  if (cleanup.preserved.length > 0) {
    parts.push(`${cleanup.preserved.length} asset(s) compartido(s) preservado(s)`);
  }
  if (cleanup.failed.length > 0) {
    parts.push(
      `advertencia: ${cleanup.failed.length} limpieza(s) de asset fallaron (el documento sí se guardó)`
    );
  }
  return parts.join(" · ");
}

function parseTagsInput(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
    )
  );
}

export default function CollectionDetailClient({
  initialCollection,
}: CollectionDetailClientProps) {
  const [collection, setCollection] =
    useState<AdminCollectionDetail>(initialCollection);
  const [name, setName] = useState(initialCollection.name);
  const [publishedDate, setPublishedDate] = useState(
    (initialCollection.publishedAt ?? initialCollection._createdAt).substring(0, 10)
  );
  const [photos, setPhotos] = useState<AdminCollectionPhoto[]>(
    initialCollection.photos
  );
  const [orderDirty, setOrderDirty] = useState(false);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasConflict, setHasConflict] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  // Asset picker state
  const [pickerMode, setPickerMode] = useState<AssetPickerMode | null>(null);

  // Rename "my choice" confirmation state
  const [pendingRenameConfirm, setPendingRenameConfirm] = useState(false);

  // Photo edit modal state
  const [editingPhoto, setEditingPhoto] = useState<AdminCollectionPhoto | null>(
    null
  );
  const [editDate, setEditDate] = useState("");
  const [editTags, setEditTags] = useState("");
  const [editReplacementAsset, setEditReplacementAsset] =
    useState<ExistingSanityAsset | null>(null);

  // Remove photo confirmation modal state
  const [removingPhoto, setRemovingPhoto] = useState<AdminCollectionPhoto | null>(
    null
  );

  // Drag-and-drop state
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  // Multi-file upload drawer + sequential attach queue (prevents _rev collisions)
  const [isUploadDrawerOpen, setIsUploadDrawerOpen] = useState(false);
  const latestRevRef = useRef(initialCollection._rev);
  const attachChainRef = useRef<Promise<void>>(Promise.resolve());

  const syncCollection = useCallback((updated: AdminCollectionDetail) => {
    latestRevRef.current = updated._rev;
    setCollection(updated);
    setName(updated.name);
    setPublishedDate(
      (updated.publishedAt ?? updated._createdAt).substring(0, 10)
    );
    setPhotos(updated.photos);
    setOrderDirty(false);
    setHasConflict(false);
  }, []);

  const handleUploadedAssetToCollection = useCallback(
    (asset: ExistingSanityAsset) => {
      const task = attachChainRef.current.then(async () => {
        const res = await fetch(
          `/api/admin/collections/${collection._id}/photos`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              _rev: latestRevRef.current,
              assetId: asset._id,
              date: new Date().toISOString().substring(0, 10),
              tags: [],
            }),
          }
        );

        const data: { collection?: AdminCollectionDetail; error?: string } =
          await res.json().catch(() => ({}));

        if (res.status === 409) {
          setHasConflict(true);
          setErrorMessage(
            data.error ??
              "La imagen se guardó en Sanity, pero hubo un conflicto de revisión al asociarla a la colección. Recarga y agrégala desde la biblioteca."
          );
          return;
        }

        if (!res.ok || !data.collection) {
          setErrorMessage(
            data.error ??
              "La imagen se guardó en Sanity, pero no pudo asociarse automáticamente a la colección."
          );
          return;
        }

        syncCollection(data.collection);
        setStatusMessage("Fotografía subida, verificada en Sanity y agregada a la colección.");
      });

      attachChainRef.current = task.catch(() => {});
      return task;
    },
    [collection._id, syncCollection]
  );

  async function reloadCollection() {
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const res = await fetch(`/api/admin/collections/${collection._id}`, {
        cache: "no-store",
      });
      const data: { collection?: AdminCollectionDetail; error?: string } =
        await res.json().catch(() => ({}));
      if (!res.ok || !data.collection) {
        setErrorMessage(data.error ?? "No fue posible recargar la colección.");
        return;
      }
      syncCollection(data.collection);
      setStatusMessage("Datos recargados desde Sanity.");
    } finally {
      setIsBusy(false);
    }
  }

  async function submitMetadataPatch(payload: {
    name?: string;
    publishedAt?: string;
    coverAssetId?: string;
  }) {
    setIsBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const res = await fetch(`/api/admin/collections/${collection._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ _rev: collection._rev, ...payload }),
      });

      const data: {
        collection?: AdminCollectionDetail;
        assetCleanup?: AssetCleanupResult;
        error?: string;
      } = await res.json().catch(() => ({}));

      if (res.status === 409) {
        setHasConflict(true);
        setErrorMessage(data.error ?? "Conflicto de revisión detectado.");
        return;
      }

      if (!res.ok || !data.collection) {
        setErrorMessage(data.error ?? "No fue posible guardar los cambios.");
        return;
      }

      syncCollection(data.collection);
      const cleanupNote = formatCleanupNotice(data.assetCleanup);
      setStatusMessage(
        cleanupNote
          ? `Cambios guardados y caché revalidada. ${cleanupNote}.`
          : "Cambios guardados correctamente y caché revalidada."
      );
    } catch {
      setErrorMessage("Error de conexión al guardar la colección.");
    } finally {
      setIsBusy(false);
    }
  }

  async function handleMetadataFormSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!name.trim() || isBusy) return;

    const trimmedName = name.trim();
    const isRenamingMyChoice =
      collection.isMyChoice && trimmedName.toLowerCase() !== "my choice";

    if (isRenamingMyChoice && !pendingRenameConfirm) {
      setPendingRenameConfirm(true);
      return;
    }

    setPendingRenameConfirm(false);
    const publishedAt = publishedDate
      ? new Date(`${publishedDate}T12:00:00.000Z`).toISOString()
      : undefined;

    await submitMetadataPatch({ name: trimmedName, publishedAt });
  }

  async function handleAddExistingPhoto(asset: ExistingSanityAsset) {
    setPickerMode(null);
    setIsBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const res = await fetch(`/api/admin/collections/${collection._id}/photos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          _rev: collection._rev,
          assetId: asset._id,
          date: new Date().toISOString().substring(0, 10),
          tags: [],
        }),
      });

      const data: { collection?: AdminCollectionDetail; error?: string } =
        await res.json().catch(() => ({}));

      if (res.status === 409) {
        setHasConflict(true);
        setErrorMessage(data.error ?? "Conflicto de revisión detectado.");
        return;
      }

      if (!res.ok || !data.collection) {
        setErrorMessage(data.error ?? "No fue posible agregar la fotografía.");
        return;
      }

      syncCollection(data.collection);
      setStatusMessage("Fotografía agregada a la colección.");
    } catch {
      setErrorMessage("Error de conexión al agregar la fotografía.");
    } finally {
      setIsBusy(false);
    }
  }

  function openPhotoEditor(photo: AdminCollectionPhoto) {
    setEditingPhoto(photo);
    setEditDate(photo.date ?? "");
    setEditTags((photo.tags ?? []).join(", "));
    setEditReplacementAsset(null);
  }

  async function handleSavePhotoEdit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingPhoto || isBusy) return;

    setIsBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const payload: {
        _rev: string;
        date?: string;
        tags?: string[];
        assetId?: string;
      } = {
        _rev: collection._rev,
        date: editDate.trim(),
        tags: parseTagsInput(editTags),
      };

      if (editReplacementAsset) {
        payload.assetId = editReplacementAsset._id;
      }

      const res = await fetch(
        `/api/admin/collections/${collection._id}/photos/${editingPhoto._key}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const data: {
        collection?: AdminCollectionDetail;
        assetCleanup?: AssetCleanupResult;
        error?: string;
      } = await res.json().catch(() => ({}));

      if (res.status === 409) {
        setHasConflict(true);
        setErrorMessage(data.error ?? "Conflicto de revisión detectado.");
        setEditingPhoto(null);
        return;
      }

      if (!res.ok || !data.collection) {
        setErrorMessage(data.error ?? "No fue posible actualizar la fotografía.");
        return;
      }

      syncCollection(data.collection);
      setEditingPhoto(null);
      const cleanupNote = formatCleanupNotice(data.assetCleanup);
      setStatusMessage(
        cleanupNote
          ? `Fotografía actualizada. ${cleanupNote}.`
          : "Fotografía actualizada correctamente."
      );
    } catch {
      setErrorMessage("Error de conexión al actualizar la fotografía.");
    } finally {
      setIsBusy(false);
    }
  }

  async function handleConfirmRemovePhoto() {
    if (!removingPhoto || isBusy) return;

    setIsBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const res = await fetch(
        `/api/admin/collections/${collection._id}/photos/${removingPhoto._key}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ _rev: collection._rev }),
        }
      );

      const data: {
        collection?: AdminCollectionDetail;
        assetCleanup?: AssetCleanupResult;
        error?: string;
      } = await res.json().catch(() => ({}));

      if (res.status === 409) {
        setHasConflict(true);
        setErrorMessage(data.error ?? "Conflicto de revisión detectado.");
        setRemovingPhoto(null);
        return;
      }

      if (!res.ok || !data.collection) {
        setErrorMessage(data.error ?? "No fue posible quitar la fotografía.");
        return;
      }

      syncCollection(data.collection);
      setRemovingPhoto(null);
      const cleanupNote = formatCleanupNotice(data.assetCleanup);
      setStatusMessage(
        cleanupNote
          ? `Fotografía quitada de la colección. ${cleanupNote}.`
          : "Fotografía quitada de la colección."
      );
    } catch {
      setErrorMessage("Error de conexión al quitar la fotografía.");
    } finally {
      setIsBusy(false);
    }
  }

  function movePhoto(fromIndex: number, toIndex: number) {
    if (
      toIndex < 0 ||
      toIndex >= photos.length ||
      fromIndex === toIndex
    ) {
      return;
    }
    const next = [...photos];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    setPhotos(next);
    setOrderDirty(true);
  }

  async function handleSaveOrder() {
    if (!orderDirty || isBusy) return;

    setIsBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const res = await fetch(
        `/api/admin/collections/${collection._id}/photos/reorder`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            _rev: collection._rev,
            orderedKeys: photos.map((p) => p._key),
          }),
        }
      );

      const data: { collection?: AdminCollectionDetail; error?: string } =
        await res.json().catch(() => ({}));

      if (res.status === 409) {
        setHasConflict(true);
        setErrorMessage(data.error ?? "Conflicto de revisión detectado.");
        return;
      }

      if (!res.ok || !data.collection) {
        setErrorMessage(data.error ?? "No fue posible guardar el orden.");
        return;
      }

      syncCollection(data.collection);
      setStatusMessage("Orden de fotografías guardado y caché revalidada.");
    } catch {
      setErrorMessage("Error de conexión al guardar el orden.");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <header className="border-b border-black/10 pb-6 space-y-3">
        <Link
          href="/admin/collections"
          className="inline-block text-[10px] uppercase tracking-[0.28em] text-foreground/50 hover:text-foreground transition-colors"
        >
          ← Volver a Colecciones
        </Link>

        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-serif text-3xl sm:text-4xl font-light text-foreground">
            {collection.name}
          </h1>

          {collection.isMyChoice && (
            <span className="bg-foreground text-accent-gold px-3 py-1 text-[9px] uppercase tracking-[0.25em] font-medium">
              Fijada en Inicio · Slot 3
            </span>
          )}
        </div>

        {collection.hasDraft && (
          <div className="border border-amber-700/35 bg-amber-50 px-4 py-3 text-xs text-amber-950">
            <strong>Aviso:</strong> Existe un borrador pendiente en Sanity Studio
            para esta colección. Los cambios aquí se aplican directamente a la versión
            publicada.
          </div>
        )}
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
          className="border border-accent-wine/30 bg-accent-wine/5 px-4 py-3 text-xs text-accent-wine flex flex-wrap items-center justify-between gap-3"
        >
          <span>{errorMessage}</span>
          {hasConflict && (
            <button
              type="button"
              onClick={reloadCollection}
              className="border border-accent-wine/40 px-3 py-1 text-[10px] uppercase tracking-[0.22em] hover:bg-accent-wine hover:text-white transition-colors"
            >
              Recargar datos
            </button>
          )}
        </div>
      )}

      {/* Metadata & Cover Section */}
      <section className="border border-black/10 bg-[#faf7f2] p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Cover preview */}
        <div className="lg:col-span-4 space-y-3">
          <p className="text-[10px] uppercase tracking-[0.28em] text-foreground/50">
            Portada actual
          </p>
          <div className="relative aspect-[3/4] w-full bg-black/5 border border-black/10 overflow-hidden">
            {collection.coverImage?.url ? (
              <SanityImage
                image={collection.coverImage}
                alt={collection.name}
                fill
                quality={80}
                sizes="(min-width: 1024px) 260px, 100vw"
                className="object-cover"
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center text-xs text-foreground/40">
                Sin portada
              </div>
            )}
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => setPickerMode({ type: "cover" })}
            className="w-full border border-black/20 py-2.5 px-4 text-[10px] uppercase tracking-[0.26em] text-foreground hover:bg-foreground hover:text-background transition-colors disabled:opacity-50"
          >
            Reemplazar portada
          </button>
        </div>

        {/* Metadata form */}
        <form
          onSubmit={handleMetadataFormSubmit}
          className="lg:col-span-8 space-y-5"
        >
          <h2 className="font-serif text-2xl font-light text-foreground">
            Metadatos de la Colección
          </h2>

          {collection.isMyChoice && (
            <p className="text-xs text-foreground/65 border-l-2 border-accent-gold pl-3 leading-relaxed">
              Esta colección está fijada automáticamente como la tercera tarjeta de la
              página de inicio porque su nombre es &ldquo;My Choice&rdquo;. Su posición
              en el inicio no se ve afectada al reordenar otras colecciones o fotos.
            </p>
          )}

          <div>
            <label
              htmlFor="collection-name"
              className="block text-[10px] uppercase tracking-[0.26em] text-foreground/60 mb-2"
            >
              Nombre
            </label>
            <input
              id="collection-name"
              type="text"
              required
              disabled={isBusy}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setPendingRenameConfirm(false);
              }}
              className="w-full bg-background border border-black/15 px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-accent-gold"
            />
          </div>

          <div>
            <label
              htmlFor="collection-date"
              className="block text-[10px] uppercase tracking-[0.26em] text-foreground/60 mb-2"
            >
              Fecha de publicación
            </label>
            <input
              id="collection-date"
              type="date"
              disabled={isBusy}
              value={publishedDate}
              onChange={(e) => setPublishedDate(e.target.value)}
              className="w-full bg-background border border-black/15 px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-accent-gold"
            />
          </div>

          {pendingRenameConfirm && (
            <div className="border border-accent-wine/40 bg-accent-wine/10 p-4 text-xs text-accent-wine space-y-2">
              <p>
                <strong>Advertencia:</strong> Renombrar &ldquo;My Choice&rdquo; quitará
                su posición fijada como la tercera tarjeta en la página de inicio. Haz
                clic nuevamente en &ldquo;Confirmar cambio de nombre&rdquo; para
                continuar.
              </p>
            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={isBusy || !name.trim()}
              className="bg-foreground text-background px-6 py-3 text-[10px] uppercase tracking-[0.3em] hover:bg-foreground/90 transition-colors disabled:opacity-50"
            >
              {isBusy
                ? "Guardando..."
                : pendingRenameConfirm
                ? "Confirmar cambio de nombre"
                : "Guardar metadatos"}
            </button>
          </div>
        </form>
      </section>

      {/* Photos Section */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-black/10 pb-4">
          <div>
            <h2 className="font-serif text-2xl font-light text-foreground">
              Fotografías ({photos.length})
            </h2>
            <p className="mt-1 text-xs text-foreground/60">
              Arrastra las tarjetas o usa las flechas para reordenar. Luego guarda el
              orden.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {orderDirty && (
              <button
                type="button"
                disabled={isBusy}
                onClick={handleSaveOrder}
                className="bg-accent-gold text-foreground px-4 py-2.5 text-[10px] uppercase tracking-[0.26em] font-medium hover:opacity-90 disabled:opacity-50"
              >
                Guardar orden
              </button>
            )}
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setIsUploadDrawerOpen((prev) => !prev)}
              className="bg-foreground text-background px-4 py-2.5 text-[10px] uppercase tracking-[0.26em] hover:bg-foreground/90 disabled:opacity-50"
            >
              {isUploadDrawerOpen ? "Ocultar cargador" : "+ Subir nuevas fotos"}
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setPickerMode({ type: "add-photo" })}
              className="border border-black/20 px-4 py-2.5 text-[10px] uppercase tracking-[0.26em] text-foreground hover:bg-foreground hover:text-background transition-colors disabled:opacity-50"
            >
              + Agregar existente
            </button>
          </div>
        </div>

        {isUploadDrawerOpen && (
          <div className="border border-black/15 bg-[#faf7f2] p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] uppercase tracking-[0.28em] text-foreground/60">
                Subir nuevas fotografías directamente a esta colección
              </p>
            </div>
            <ImageUploaderPanel
              multiple
              onAssetReady={handleUploadedAssetToCollection}
            />
          </div>
        )}

        {photos.length === 0 ? (
          <div className="border border-dashed border-black/15 bg-[#faf7f2] p-10 text-center">
            <p className="text-xs uppercase tracking-[0.25em] text-foreground/50">
              Esta colección aún no tiene fotografías
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {photos.map((photo, index) => (
              <article
                key={photo._key}
                draggable
                onDragStart={() => setDragIndex(index)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null && dragIndex !== index) {
                    movePhoto(dragIndex, index);
                  }
                  setDragIndex(null);
                }}
                onDragEnd={() => setDragIndex(null)}
                className={`border bg-[#faf7f2] overflow-hidden flex flex-col transition-colors ${
                  dragIndex === index
                    ? "border-accent-gold opacity-70"
                    : "border-black/10"
                }`}
              >
                <div className="relative aspect-[4/5] w-full bg-black/5 overflow-hidden">
                  {photo.image?.url ? (
                    <SanityImage
                      image={photo.image}
                      alt={`${collection.name} #${index + 1}`}
                      fill
                      quality={75}
                      sizes="(min-width: 1024px) 260px, (min-width: 640px) 45vw, 100vw"
                      className="object-cover"
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center text-xs text-foreground/40">
                      Sin imagen
                    </div>
                  )}
                  <span className="absolute top-2 left-2 bg-foreground/85 text-background px-2 py-0.5 text-[9px] uppercase tracking-widest">
                    #{index + 1}
                  </span>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div className="space-y-1.5">
                    <p className="text-[10px] uppercase tracking-[0.22em] text-foreground/55">
                      {photo.date ?? "Sin fecha"}
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {photo.tags && photo.tags.length > 0 ? (
                        photo.tags.map((tag) => (
                          <span
                            key={tag}
                            className="text-[9px] uppercase tracking-wider bg-black/[0.06] text-foreground/75 px-2 py-0.5"
                          >
                            #{tag}
                          </span>
                        ))
                      ) : (
                        <span className="text-[10px] text-foreground/40 italic">
                          Sin etiquetas
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-black/10 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={index === 0 || isBusy}
                        onClick={() => movePhoto(index, index - 1)}
                        className="border border-black/15 px-2 py-1 text-xs text-foreground/70 hover:text-foreground disabled:opacity-30"
                        aria-label="Mover antes"
                        title="Mover antes"
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        disabled={index === photos.length - 1 || isBusy}
                        onClick={() => movePhoto(index, index + 1)}
                        className="border border-black/15 px-2 py-1 text-xs text-foreground/70 hover:text-foreground disabled:opacity-30"
                        aria-label="Mover después"
                        title="Mover después"
                      >
                        →
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openPhotoEditor(photo)}
                        className="border border-black/20 px-2.5 py-1 text-[9px] uppercase tracking-[0.22em] text-foreground hover:bg-foreground hover:text-background transition-colors"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setRemovingPhoto(photo)}
                        className="border border-accent-wine/30 px-2.5 py-1 text-[9px] uppercase tracking-[0.22em] text-accent-wine hover:bg-accent-wine hover:text-white transition-colors"
                      >
                        Quitar
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Edit Photo Modal */}
      {editingPhoto && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Editar fotografía"
          onClick={() => !isBusy && setEditingPhoto(null)}
        >
          <div
            className="w-full max-w-lg bg-[#faf7f2] border border-black/15 p-6 sm:p-8 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-serif text-2xl font-light text-foreground">
              Editar Fotografía
            </h2>

            <form onSubmit={handleSavePhotoEdit} className="mt-5 space-y-5">
              <div>
                <span className="block text-[10px] uppercase tracking-[0.26em] text-foreground/60 mb-2">
                  Imagen
                </span>
                <div className="flex items-center gap-4 border border-black/15 bg-background p-3">
                  <div className="relative w-16 h-20 shrink-0 bg-black/5 overflow-hidden">
                    <SanityImage
                      image={
                        editReplacementAsset
                          ? {
                              url: editReplacementAsset.url,
                              lqip: editReplacementAsset.lqip,
                            }
                          : editingPhoto.image
                      }
                      alt="Vista previa"
                      fill
                      sizes="64px"
                      className="object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <p className="text-xs text-foreground/75 truncate">
                      {editReplacementAsset
                        ? `Nueva: ${editReplacementAsset.originalFilename ?? editReplacementAsset._id}`
                        : "Imagen actual"}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setPickerMode({
                          type: "replace-photo",
                          photoKey: editingPhoto._key,
                        })
                      }
                      className="text-[10px] uppercase tracking-[0.22em] text-accent-gold hover:underline"
                    >
                      Reemplazar con otro asset existente
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="edit-photo-date"
                  className="block text-[10px] uppercase tracking-[0.26em] text-foreground/60 mb-2"
                >
                  Fecha (YYYY-MM-DD)
                </label>
                <input
                  id="edit-photo-date"
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full bg-background border border-black/15 px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-accent-gold"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-photo-tags"
                  className="block text-[10px] uppercase tracking-[0.26em] text-foreground/60 mb-2"
                >
                  Etiquetas (separadas por coma)
                </label>
                <input
                  id="edit-photo-tags"
                  type="text"
                  value={editTags}
                  onChange={(e) => setEditTags(e.target.value)}
                  placeholder="retrato, editorial, lima"
                  className="w-full bg-background border border-black/15 px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-accent-gold"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-black/10">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setEditingPhoto(null)}
                  className="border border-black/15 px-4 py-2 text-[10px] uppercase tracking-[0.25em] text-foreground/70"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isBusy}
                  className="bg-foreground text-background px-5 py-2 text-[10px] uppercase tracking-[0.28em] hover:bg-foreground/90 disabled:opacity-50"
                >
                  {isBusy ? "Guardando..." : "Guardar cambios"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Remove Photo Confirmation Modal */}
      {removingPhoto && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar eliminación de fotografía"
          onClick={() => !isBusy && setRemovingPhoto(null)}
        >
          <div
            className="w-full max-w-md bg-[#faf7f2] border border-black/15 p-6 sm:p-7 shadow-lg space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-serif text-2xl font-light text-foreground">
              Quitar fotografía
            </h2>
            <p className="text-sm text-foreground/75 leading-relaxed">
              Se eliminará esta referencia de la colección. Si la imagen no está siendo
              utilizada en ningún otro documento o borrador de Sanity, el asset también
              se eliminará permanentemente.
            </p>
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-black/10">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setRemovingPhoto(null)}
                className="border border-black/15 px-4 py-2 text-[10px] uppercase tracking-[0.25em] text-foreground/70"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={handleConfirmRemovePhoto}
                className="bg-accent-wine text-white px-5 py-2 text-[10px] uppercase tracking-[0.28em] hover:opacity-90 disabled:opacity-50"
              >
                {isBusy ? "Quitando..." : "Confirmar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Shared Existing-Asset Picker */}
      <AssetPickerModal
        isOpen={pickerMode !== null}
        title={
          pickerMode?.type === "cover"
            ? "Reemplazar imagen de portada"
            : pickerMode?.type === "add-photo"
            ? "Agregar imagen existente a la colección"
            : "Reemplazar imagen de la fotografía"
        }
        selectedAssetId={
          pickerMode?.type === "cover"
            ? collection.coverImage?.asset?._ref
            : pickerMode?.type === "replace-photo"
            ? editingPhoto?.image?.asset?._ref
            : undefined
        }
        onSelect={(asset) => {
          if (pickerMode?.type === "cover") {
            setPickerMode(null);
            void submitMetadataPatch({ coverAssetId: asset._id });
          } else if (pickerMode?.type === "add-photo") {
            void handleAddExistingPhoto(asset);
          } else if (pickerMode?.type === "replace-photo") {
            setEditReplacementAsset(asset);
            setPickerMode(null);
          }
        }}
        onClose={() => setPickerMode(null)}
      />
    </div>
  );
}
