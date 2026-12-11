"use client";

import { upload } from "@vercel/blob/client";
import { useCallback, useRef, useState } from "react";
import SanityImage from "@/app/components/ui/SanityImage";
import type { ExistingSanityAsset } from "@/app/lib/admin/assets";

const MAX_UPLOAD_BYTES = 40 * 1024 * 1024; // 40 MB
const MAX_CONCURRENT_UPLOADS = 2;
const ALLOWED_MIME_SET = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

type UploadStage =
  | "queued"
  | "uploading_blob"
  | "committing_sanity"
  | "done"
  | "error"
  | "cancelled";

interface UploadItem {
  localId: string;
  fingerprint: string;
  file: File;
  stage: UploadStage;
  blobLoadedBytes: number;
  blobTotalBytes: number;
  blobPercentage: number;
  uploadTicket?: string;
  blobUploaded: boolean;
  asset?: ExistingSanityAsset;
  error?: string;
  cleanupWarning?: string;
  attachWarning?: string;
}

interface ImageUploaderPanelProps {
  multiple?: boolean;
  disabled?: boolean;
  onAssetReady?: (asset: ExistingSanityAsset) => Promise<void> | void;
  actionLabel?: string;
  onSelectUploadedAsset?: (asset: ExistingSanityAsset) => void;
}

function formatMB(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ImageUploaderPanel({
  multiple = true,
  disabled = false,
  onAssetReady,
  actionLabel,
  onSelectUploadedAsset,
}: ImageUploaderPanelProps) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [batchNotice, setBatchNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const controllersRef = useRef<Map<string, AbortController>>(new Map());
  const activeCountRef = useRef(0);
  const itemsRef = useRef<UploadItem[]>([]);
  const nextIdRef = useRef(0);

  const updateItems = useCallback(
    (updater: (prev: UploadItem[]) => UploadItem[]) => {
      setItems((prev) => {
        const next = updater(prev);
        itemsRef.current = next;
        return next;
      });
    },
    []
  );

  const updateItem = useCallback(
    (localId: string, patch: Partial<UploadItem>) => {
      updateItems((prev) =>
        prev.map((item) =>
          item.localId === localId ? { ...item, ...patch } : item
        )
      );
    },
    [updateItems]
  );

  async function processItem(localId: string) {
    const current = itemsRef.current.find((i) => i.localId === localId);
    if (!current || current.stage !== "queued") return;

      activeCountRef.current += 1;
      const controller = new AbortController();
      controllersRef.current.set(localId, controller);

      let uploadTicket = current.uploadTicket;
      let blobUploaded = current.blobUploaded;

      try {
        // Step 1 & 2: Initialize ticket + direct upload to private Vercel Blob
        // (Skipped on retry if the private Blob was already uploaded and only Sanity commit failed)
        if (!blobUploaded || !uploadTicket) {
          updateItem(localId, {
            stage: "uploading_blob",
            error: undefined,
            blobLoadedBytes: 0,
            blobTotalBytes: current.file.size,
            blobPercentage: 0,
          });

          const initRes = await fetch("/api/admin/uploads/init", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              filename: current.file.name,
              size: current.file.size,
              contentType: current.file.type,
            }),
            signal: controller.signal,
          });

          const initData: {
            pathname?: string;
            uploadTicket?: string;
            error?: string;
          } = await initRes.json().catch(() => ({}));

          if (!initRes.ok || !initData.pathname || !initData.uploadTicket) {
            throw new Error(
              initData.error ?? "No fue posible iniciar la carga temporal."
            );
          }

          uploadTicket = initData.uploadTicket;
          updateItem(localId, { uploadTicket });

          await upload(initData.pathname, current.file, {
            access: "private",
            handleUploadUrl: "/api/admin/uploads/token",
            clientPayload: JSON.stringify({ uploadTicket }),
            multipart: true,
            abortSignal: controller.signal,
            onUploadProgress: (progress) => {
              updateItem(localId, {
                blobLoadedBytes: progress.loaded,
                blobTotalBytes: progress.total || current.file.size,
                blobPercentage: Math.round(progress.percentage),
              });
            },
          });

          blobUploaded = true;
          updateItem(localId, {
            blobUploaded: true,
            blobLoadedBytes: current.file.size,
            blobTotalBytes: current.file.size,
            blobPercentage: 100,
          });
        }

        // Step 3: Server-side stream from private Blob to Sanity + verification + temp Blob deletion
        updateItem(localId, {
          stage: "committing_sanity",
          error: undefined,
        });

        const commitRes = await fetch("/api/admin/uploads/commit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ uploadTicket }),
        });

        const commitData: {
          asset?: ExistingSanityAsset;
          tempCleanup?: { deleted: boolean; error?: string };
          error?: string;
        } = await commitRes.json().catch(() => ({}));

        if (!commitRes.ok || !commitData.asset) {
          // If the signed ticket expired (403) or the temporary Blob was already
          // swept/missing (404), clear blobUploaded so a retry cleanly re-stages.
          if (commitRes.status === 403 || commitRes.status === 404) {
            blobUploaded = false;
            uploadTicket = undefined;
            updateItem(localId, {
              blobUploaded: false,
              uploadTicket: undefined,
            });
          }
          throw new Error(
            commitData.error ?? "No fue posible transferir la imagen a Sanity."
          );
        }

        const cleanupWarning =
          commitData.tempCleanup && !commitData.tempCleanup.deleted
            ? `Imagen guardada en Sanity, pero la limpieza temporal falló: ${commitData.tempCleanup.error ?? "error desconocido"}`
            : undefined;

        updateItem(localId, {
          stage: "done",
          asset: commitData.asset,
          cleanupWarning,
          attachWarning: undefined,
        });

        if (onAssetReady) {
          try {
            await onAssetReady(commitData.asset);
          } catch (attachErr) {
            updateItem(localId, {
              attachWarning:
                attachErr instanceof Error
                  ? attachErr.message
                  : "Imagen guardada en Sanity, pero no fue posible asociarla automáticamente.",
            });
          }
        }
      } catch (err) {
        const isAbort =
          controller.signal.aborted ||
          (err instanceof Error &&
            (err.name === "AbortError" ||
              err.name === "BlobRequestAbortedError"));

        if (isAbort) {
          updateItem(localId, {
            stage: "cancelled",
            error: "Carga cancelada por el usuario.",
          });
          if (uploadTicket) {
            void fetch("/api/admin/uploads/cleanup", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ uploadTicket }),
            }).catch(() => {});
          }
        } else {
          updateItem(localId, {
            stage: "error",
            error:
              err instanceof Error
                ? err.message
                : "Error inesperado durante la carga.",
          });
        }
      } finally {
        controllersRef.current.delete(localId);
        activeCountRef.current = Math.max(0, activeCountRef.current - 1);

        // Drain next queued item within concurrency cap
        const nextQueued = itemsRef.current.find((i) => i.stage === "queued");
        if (nextQueued) {
          void processItem(nextQueued.localId);
        }
      }
  }

  function pumpQueue() {
    while (activeCountRef.current < MAX_CONCURRENT_UPLOADS) {
      const nextQueued = itemsRef.current.find((i) => i.stage === "queued");
      if (!nextQueued) break;
      void processItem(nextQueued.localId);
    }
  }

  function enqueueFiles(fileList: FileList | File[]) {
    if (disabled) return;
    setBatchNotice(null);

    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const filesToAdd = multiple ? incoming : incoming.slice(0, 1);
    const existingFingerprints = new Set(
      itemsRef.current
        .filter((i) => i.stage !== "cancelled")
        .map((i) => i.fingerprint)
    );

    let skippedDuplicates = 0;
    const created: UploadItem[] = [];

    for (const file of filesToAdd) {
      const fingerprint = `${file.name}:${file.size}:${file.lastModified}`;
      if (existingFingerprints.has(fingerprint)) {
        skippedDuplicates += 1;
        continue;
      }
      existingFingerprints.add(fingerprint);

      nextIdRef.current += 1;
      const localId = `upload-${nextIdRef.current}`;

      if (!ALLOWED_MIME_SET.has(file.type)) {
        created.push({
          localId,
          fingerprint,
          file,
          stage: "error",
          blobLoadedBytes: 0,
          blobTotalBytes: file.size,
          blobPercentage: 0,
          blobUploaded: false,
          error: "Formato no soportado. Solo se permiten JPEG, PNG, WebP o AVIF.",
        });
        continue;
      }

      if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
        created.push({
          localId,
          fingerprint,
          file,
          stage: "error",
          blobLoadedBytes: 0,
          blobTotalBytes: file.size,
          blobPercentage: 0,
          blobUploaded: false,
          error: `El archivo (${formatMB(file.size)}) excede el límite máximo de 40 MB.`,
        });
        continue;
      }

      created.push({
        localId,
        fingerprint,
        file,
        stage: "queued",
        blobLoadedBytes: 0,
        blobTotalBytes: file.size,
        blobPercentage: 0,
        blobUploaded: false,
      });
    }

    if (skippedDuplicates > 0) {
      setBatchNotice(
        `Se omitieron ${skippedDuplicates} archivo(s) duplicado(s) ya presentes en el lote.`
      );
    }

    if (created.length === 0) return;

    updateItems((prev) => (multiple ? [...prev, ...created] : created));
    setTimeout(pumpQueue, 0);
  }

  function handleCancel(localId: string) {
    const controller = controllersRef.current.get(localId);
    if (controller) {
      controller.abort();
    } else {
      updateItem(localId, {
        stage: "cancelled",
        error: "Carga cancelada por el usuario.",
      });
    }
  }

  function handleRetryOne(localId: string) {
    const item = itemsRef.current.find((i) => i.localId === localId);
    if (!item || (item.stage !== "error" && item.stage !== "cancelled")) return;
    if (!ALLOWED_MIME_SET.has(item.file.type) || item.file.size > MAX_UPLOAD_BYTES) {
      return;
    }

    updateItem(localId, {
      stage: "queued",
      error: undefined,
    });
    setTimeout(pumpQueue, 0);
  }

  function handleRetryAllFailed() {
    updateItems((prev) =>
      prev.map((item) => {
        if (
          (item.stage === "error" || item.stage === "cancelled") &&
          ALLOWED_MIME_SET.has(item.file.type) &&
          item.file.size > 0 &&
          item.file.size <= MAX_UPLOAD_BYTES
        ) {
          return { ...item, stage: "queued" as const, error: undefined };
        }
        return item;
      })
    );
    setTimeout(pumpQueue, 0);
  }

  const totalCount = items.length;
  const doneCount = items.filter((i) => i.stage === "done").length;
  const failedCount = items.filter(
    (i) => i.stage === "error" || i.stage === "cancelled"
  ).length;
  const activeBytesLoaded = items.reduce(
    (acc, i) => acc + (i.stage === "done" ? i.file.size : i.blobLoadedBytes),
    0
  );
  const activeBytesTotal = items.reduce((acc, i) => acc + i.file.size, 0);
  const aggregatePercent =
    activeBytesTotal > 0
      ? Math.min(100, Math.round((activeBytesLoaded / activeBytesTotal) * 100))
      : 0;

  return (
    <div className="space-y-5">
      {/* Dropzone */}
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
        aria-label={
          multiple
            ? "Seleccionar o arrastrar fotografías para subir"
            : "Seleccionar o arrastrar una fotografía para subir"
        }
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files?.length) {
            enqueueFiles(e.dataTransfer.files);
          }
        }}
        onClick={() => !disabled && fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if (!disabled && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        className={`border border-dashed p-8 text-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-gold ${
          isDragging
            ? "border-accent-gold bg-accent-gold/10"
            : "border-black/25 bg-background hover:border-accent-gold"
        } ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple={multiple}
          accept="image/jpeg,image/png,image/webp,image/avif"
          disabled={disabled}
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              enqueueFiles(e.target.files);
              e.target.value = "";
            }
          }}
        />
        <p className="text-xs uppercase tracking-[0.28em] text-foreground/70 font-medium">
          {multiple
            ? "Arrastra fotografías aquí o haz clic para seleccionar varias"
            : "Arrastra una fotografía aquí o haz clic para seleccionar"}
        </p>
        <p className="mt-2 text-[11px] text-foreground/50">
          Originales JPEG, PNG, WebP o AVIF hasta 40 MB · Almacenamiento permanente en
          Sanity Assets
        </p>
      </div>

      {batchNotice && (
        <p className="text-xs text-foreground/65 border-l-2 border-accent-gold pl-3">
          {batchNotice}
        </p>
      )}

      {/* Batch Summary */}
      {totalCount > 0 && (
        <div className="border border-black/10 bg-[#faf7f2] p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="uppercase tracking-[0.22em] text-foreground/70">
              Progreso del lote: {doneCount} / {totalCount} en Sanity (
              {aggregatePercent}% transferido)
            </span>
            <div className="flex items-center gap-2">
              {failedCount > 0 && (
                <button
                  type="button"
                  onClick={handleRetryAllFailed}
                  className="border border-accent-gold px-3 py-1 text-[10px] uppercase tracking-[0.22em] text-foreground hover:bg-accent-gold/20"
                >
                  Reintentar fallidos ({failedCount})
                </button>
              )}
            </div>
          </div>
          <div className="h-1.5 w-full bg-black/10 overflow-hidden">
            <div
              className="h-full bg-accent-gold transition-all duration-300"
              style={{ width: `${aggregatePercent}%` }}
            />
          </div>
        </div>
      )}

      {/* Per-File Queue */}
      {items.length > 0 && (
        <ul className="space-y-2.5">
          {items.map((item) => (
            <li
              key={item.localId}
              className="border border-black/10 bg-[#faf7f2] p-3.5 flex flex-col sm:flex-row sm:items-center gap-3.5"
            >
              {/* Verified Sanity Thumbnail */}
              <div className="relative w-14 h-14 shrink-0 bg-black/5 border border-black/10 overflow-hidden flex items-center justify-center">
                {item.asset?.url ? (
                  <SanityImage
                    image={{
                      url: item.asset.url,
                      lqip: item.asset.lqip,
                    }}
                    alt={item.file.name}
                    fill
                    sizes="56px"
                    className="object-cover"
                  />
                ) : (
                  <span className="text-[9px] uppercase tracking-wider text-foreground/40">
                    IMG
                  </span>
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-foreground truncate">
                    {item.file.name}
                  </p>
                  <span className="text-[10px] text-foreground/50 shrink-0">
                    {formatMB(item.file.size)}
                  </span>
                </div>

                {item.stage === "queued" && (
                  <p className="text-[11px] text-foreground/55">En cola...</p>
                )}

                {item.stage === "uploading_blob" && (
                  <div className="space-y-1">
                    <p className="text-[11px] text-foreground/75">
                      Paso 1/2 · Subiendo original ({item.blobPercentage}% ·{" "}
                      {formatMB(item.blobLoadedBytes)} /{" "}
                      {formatMB(item.blobTotalBytes)})
                    </p>
                    <div className="h-1 w-full bg-black/10 overflow-hidden">
                      <div
                        className="h-full bg-foreground transition-all duration-150"
                        style={{ width: `${item.blobPercentage}%` }}
                      />
                    </div>
                  </div>
                )}

                {item.stage === "committing_sanity" && (
                  <p className="text-[11px] text-accent-gold font-medium">
                    Paso 2/2 · Verificando y transfiriendo a Sanity Assets...
                  </p>
                )}

                {item.stage === "done" && (
                  <div className="space-y-0.5">
                    <p className="text-[11px] text-accent-olive font-medium">
                      Verificado en Sanity
                      {item.asset?.width && item.asset?.height
                        ? ` (${item.asset.width}×${item.asset.height})`
                        : ""}
                    </p>
                    {item.cleanupWarning && (
                      <p className="text-[10px] text-amber-800">
                        {item.cleanupWarning}
                      </p>
                    )}
                    {item.attachWarning && (
                      <p className="text-[10px] text-accent-wine">
                        {item.attachWarning}
                      </p>
                    )}
                  </div>
                )}

                {(item.stage === "error" || item.stage === "cancelled") && (
                  <p className="text-[11px] text-accent-wine">{item.error}</p>
                )}
              </div>

              {/* Item Actions */}
              <div className="flex items-center gap-2 shrink-0">
                {(item.stage === "queued" ||
                  item.stage === "uploading_blob") && (
                  <button
                    type="button"
                    onClick={() => handleCancel(item.localId)}
                    className="border border-black/20 px-2.5 py-1 text-[10px] uppercase tracking-[0.2em] text-foreground/70 hover:text-foreground"
                  >
                    Cancelar
                  </button>
                )}

                {(item.stage === "error" || item.stage === "cancelled") &&
                  ALLOWED_MIME_SET.has(item.file.type) &&
                  item.file.size > 0 &&
                  item.file.size <= MAX_UPLOAD_BYTES && (
                    <button
                      type="button"
                      onClick={() => handleRetryOne(item.localId)}
                      className="border border-accent-gold px-2.5 py-1 text-[10px] uppercase tracking-[0.2em] text-foreground hover:bg-accent-gold/20"
                    >
                      Reintentar
                    </button>
                  )}

                {item.stage === "done" &&
                  item.asset &&
                  onSelectUploadedAsset && (
                    <button
                      type="button"
                      onClick={() => onSelectUploadedAsset(item.asset!)}
                      className="bg-foreground text-background px-3 py-1.5 text-[10px] uppercase tracking-[0.22em] hover:bg-foreground/90"
                    >
                      {actionLabel ?? "Seleccionar"}
                    </button>
                  )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
