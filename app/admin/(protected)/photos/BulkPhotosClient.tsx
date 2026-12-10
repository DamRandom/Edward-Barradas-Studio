"use client";

import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import type { ExistingSanityAsset } from "@/app/lib/admin/assets";
import type {
  AdminCollectionDetail,
  AdminCollectionSummary,
} from "@/app/lib/admin/collections";
import ImageUploaderPanel from "../collections/ImageUploaderPanel";

interface BulkPhotosClientProps {
  collections: AdminCollectionSummary[];
  sanityReady: boolean;
  blobReady: boolean;
}

export default function BulkPhotosClient({
  collections,
  sanityReady,
  blobReady,
}: BulkPhotosClientProps) {
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>("");
  const [defaultDate, setDefaultDate] = useState(() =>
    new Date().toISOString().substring(0, 10)
  );
  const [defaultTags, setDefaultTags] = useState("");
  const [attachStatus, setAttachStatus] = useState<string | null>(null);
  const [attachError, setAttachError] = useState<string | null>(null);

  const revByCollectionRef = useRef<Map<string, string>>(
    new Map(collections.map((c) => [c._id, c._rev]))
  );
  const attachChainRef = useRef<Promise<void>>(Promise.resolve());

  const handleAssetReady = useCallback(
    (asset: ExistingSanityAsset) => {
      if (!selectedCollectionId) {
        setAttachStatus(
          "Imagen verificada en Sanity Assets y disponible en la biblioteca."
        );
        return;
      }

      const targetId = selectedCollectionId;
      const tags = Array.from(
        new Set(
          defaultTags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
        )
      );

      const task = attachChainRef.current.then(async () => {
        let rev = revByCollectionRef.current.get(targetId);
        if (!rev) {
          const getRes = await fetch(`/api/admin/collections/${targetId}`, {
            cache: "no-store",
          });
          const getData: { collection?: AdminCollectionDetail } = await getRes
            .json()
            .catch(() => ({}));
          rev = getData.collection?._rev;
        }

        if (!rev) {
          setAttachError(
            "La imagen se guardó en Sanity, pero no se pudo obtener la revisión de la colección."
          );
          return;
        }

        const res = await fetch(`/api/admin/collections/${targetId}/photos`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            _rev: rev,
            assetId: asset._id,
            date: defaultDate || undefined,
            tags,
          }),
        });

        const data: { collection?: AdminCollectionDetail; error?: string } =
          await res.json().catch(() => ({}));

        if (!res.ok || !data.collection) {
          setAttachError(
            data.error ??
              "La imagen se guardó en Sanity, pero falló al asociarse a la colección."
          );
          return;
        }

        revByCollectionRef.current.set(targetId, data.collection._rev);
        setAttachError(null);
        setAttachStatus(
          `Fotografía verificada en Sanity y agregada a "${data.collection.name}".`
        );
      });

      attachChainRef.current = task.catch(() => {});
      return task;
    },
    [selectedCollectionId, defaultDate, defaultTags]
  );

  const isReady = sanityReady && blobReady;

  return (
    <div className="space-y-8">
      <header className="border-b border-black/10 pb-6">
        <p className="text-[10px] uppercase tracking-[0.35em] text-foreground/45">
          Archivo Fotográfico
        </p>
        <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-light text-foreground">
          Carga de Fotografías
        </h1>
        <p className="mt-2 text-xs text-foreground/60 max-w-2xl leading-relaxed">
          Sube fotografías originales de alta resolución (hasta 40 MB por archivo) de
          forma individual o por lotes. Las imágenes se transfieren de forma segura y
          se almacenan permanentemente en Sanity Assets.
        </p>
      </header>

      {!blobReady && (
        <div className="border border-accent-gold/50 bg-accent-gold/10 px-4 py-3 text-xs text-foreground/85">
          Falta configurar <code>BLOB_READ_WRITE_TOKEN</code> (almacenamiento temporal
          privado de Vercel Blob) en las variables de entorno del servidor para
          habilitar cargas directas.
        </div>
      )}

      {!sanityReady && (
        <div className="border border-accent-wine/30 bg-accent-wine/5 px-4 py-3 text-xs text-accent-wine">
          Falta configurar <code>SANITY_API_WRITE_TOKEN</code> en el servidor.
        </div>
      )}

      {/* Optional target collection selector */}
      <section className="border border-black/10 bg-[#faf7f2] p-6 space-y-5">
        <h2 className="font-serif text-xl font-light text-foreground">
          Destino de las Fotografías
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="bulk-target-collection"
              className="block text-[10px] uppercase tracking-[0.26em] text-foreground/60 mb-2"
            >
              Colección (opcional)
            </label>
            <select
              id="bulk-target-collection"
              value={selectedCollectionId}
              onChange={(e) => setSelectedCollectionId(e.target.value)}
              className="w-full bg-background border border-black/15 px-3 py-2.5 text-sm text-foreground outline-none focus:border-accent-gold"
            >
              <option value="">Solo subir a la biblioteca de Sanity</option>
              {collections.map((col) => (
                <option key={col._id} value={col._id}>
                  {col.name} ({col.photoCount} fotos)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="bulk-default-date"
              className="block text-[10px] uppercase tracking-[0.26em] text-foreground/60 mb-2"
            >
              Fecha por defecto
            </label>
            <input
              id="bulk-default-date"
              type="date"
              disabled={!selectedCollectionId}
              value={defaultDate}
              onChange={(e) => setDefaultDate(e.target.value)}
              className="w-full bg-background border border-black/15 px-3 py-2.5 text-sm text-foreground outline-none focus:border-accent-gold disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="bulk-default-tags"
              className="block text-[10px] uppercase tracking-[0.26em] text-foreground/60 mb-2"
            >
              Etiquetas por defecto
            </label>
            <input
              id="bulk-default-tags"
              type="text"
              disabled={!selectedCollectionId}
              value={defaultTags}
              onChange={(e) => setDefaultTags(e.target.value)}
              placeholder="retrato, editorial"
              className="w-full bg-background border border-black/15 px-3 py-2.5 text-sm text-foreground outline-none focus:border-accent-gold disabled:opacity-50"
            />
          </div>
        </div>

        {selectedCollectionId && (
          <div className="pt-1">
            <Link
              href={`/admin/collections/${selectedCollectionId}`}
              className="text-[10px] uppercase tracking-[0.25em] text-accent-gold hover:underline"
            >
              Ir a gestionar esta colección →
            </Link>
          </div>
        )}
      </section>

      {attachStatus && (
        <div
          role="status"
          className="border border-accent-olive/35 bg-accent-olive/10 px-4 py-3 text-xs text-accent-olive"
        >
          {attachStatus}
        </div>
      )}

      {attachError && (
        <div
          role="alert"
          className="border border-accent-wine/30 bg-accent-wine/5 px-4 py-3 text-xs text-accent-wine"
        >
          {attachError}
        </div>
      )}

      <ImageUploaderPanel
        multiple
        disabled={!isReady}
        onAssetReady={handleAssetReady}
      />
    </div>
  );
}
