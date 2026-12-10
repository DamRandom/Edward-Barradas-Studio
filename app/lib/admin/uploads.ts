import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { del, get, list } from "@vercel/blob";
import { z } from "zod";
import type { ExistingSanityAsset } from "@/app/lib/admin/assets";
import { apiVersion, dataset, projectId } from "@/sanity/env";
import { getSanityRawWriteClient } from "@/sanity/lib/writeClient";

export const TEMP_UPLOAD_PREFIX = "tmp-admin-uploads/";
export const MAX_UPLOAD_BYTES = 40 * 1024 * 1024; // 40 MB
export const STALE_BLOB_MAX_AGE_MS = 60 * 60 * 1000; // 1 hour
export const UPLOAD_TICKET_TTL_SECONDS = 60 * 60; // 1 hour

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
] as const;

export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export const initUploadSchema = z.object({
  filename: z.string().trim().min(1, "Nombre de archivo requerido.").max(200),
  size: z
    .number()
    .int()
    .positive("El archivo está vacío.")
    .max(MAX_UPLOAD_BYTES, "El archivo excede el límite máximo de 40 MB."),
  contentType: z.enum(ALLOWED_IMAGE_MIME_TYPES, {
    error: "Formato no soportado. Usa JPEG, PNG, WebP o AVIF.",
  }),
});

export const commitUploadSchema = z.object({
  uploadTicket: z.string().trim().min(1, "Falta el ticket de carga."),
});

export const cleanupUploadSchema = z
  .object({
    uploadTicket: z.string().trim().min(1).optional(),
  })
  .optional();

export interface UploadTicketPayload {
  uploadId: string;
  pathname: string;
  filename: string;
  expectedSize: number;
  sub: string;
  iat: number;
  exp: number;
}

export interface TempCleanupResult {
  deleted: boolean;
  error?: string;
}

export class UploadError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function isBlobStagingConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

function getSigningSecret(): string {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new UploadError(
      "Configuración de seguridad incompleta en el servidor.",
      503
    );
  }
  return secret;
}

function signTicketBody(encoded: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`upload-ticket:${encoded}`)
    .digest("base64url");
}

export function sanitizeUploadFilename(rawFilename: string): string {
  const base = rawFilename.split(/[\\/]/).pop() ?? "image.jpg";
  const cleaned = base
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^\.+/, "")
    .slice(0, 120);

  return cleaned || "image.jpg";
}

export function createUploadTicket(params: {
  username: string;
  filename: string;
  size: number;
}): { uploadId: string; pathname: string; uploadTicket: string } {
  const secret = getSigningSecret();
  const uploadId = randomBytes(16).toString("hex");
  const safeFilename = sanitizeUploadFilename(params.filename);
  const pathname = `${TEMP_UPLOAD_PREFIX}${uploadId}/${safeFilename}`;
  const nowSeconds = Math.floor(Date.now() / 1000);

  const payload: UploadTicketPayload = {
    uploadId,
    pathname,
    filename: safeFilename,
    expectedSize: params.size,
    sub: params.username,
    iat: nowSeconds,
    exp: nowSeconds + UPLOAD_TICKET_TTL_SECONDS,
  };

  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const signature = signTicketBody(encoded, secret);

  return {
    uploadId,
    pathname,
    uploadTicket: `${encoded}.${signature}`,
  };
}

export function verifyUploadTicket(
  ticket: string,
  expectedUsername: string
): UploadTicketPayload | null {
  try {
    const secret = getSigningSecret();
    const parts = ticket.split(".");
    if (parts.length !== 2) return null;

    const [encoded, providedSig] = parts;
    if (!encoded || !providedSig) return null;

    const expectedSig = signTicketBody(encoded, secret);
    const providedBuf = Buffer.from(providedSig, "utf8");
    const expectedBuf = Buffer.from(expectedSig, "utf8");
    if (
      providedBuf.length !== expectedBuf.length ||
      !timingSafeEqual(providedBuf, expectedBuf)
    ) {
      return null;
    }

    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as Partial<UploadTicketPayload>;

    if (
      typeof payload.uploadId !== "string" ||
      typeof payload.pathname !== "string" ||
      typeof payload.filename !== "string" ||
      typeof payload.expectedSize !== "number" ||
      typeof payload.sub !== "string" ||
      typeof payload.iat !== "number" ||
      typeof payload.exp !== "number"
    ) {
      return null;
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    if (
      payload.exp <= nowSeconds ||
      payload.iat > nowSeconds + 60 ||
      payload.sub.toLowerCase() !== expectedUsername.toLowerCase() ||
      !payload.pathname.startsWith(TEMP_UPLOAD_PREFIX) ||
      payload.pathname.includes("..") ||
      payload.expectedSize <= 0 ||
      payload.expectedSize > MAX_UPLOAD_BYTES
    ) {
      return null;
    }

    return payload as UploadTicketPayload;
  } catch {
    return null;
  }
}

/**
 * Validates actual binary image magic bytes (never trusts filename or browser MIME alone).
 */
export function detectImageMimeFromMagicBytes(
  header: Uint8Array
): AllowedImageMimeType | null {
  if (header.length < 12) return null;

  // JPEG: FF D8 FF
  if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    header[0] === 0x89 &&
    header[1] === 0x50 &&
    header[2] === 0x4e &&
    header[3] === 0x47 &&
    header[4] === 0x0d &&
    header[5] === 0x0a &&
    header[6] === 0x1a &&
    header[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP: RIFF....WEBP
  if (
    header[0] === 0x52 &&
    header[1] === 0x49 &&
    header[2] === 0x46 &&
    header[3] === 0x46 &&
    header[8] === 0x57 &&
    header[9] === 0x45 &&
    header[10] === 0x42 &&
    header[11] === 0x50
  ) {
    return "image/webp";
  }

  // AVIF (ISO BMFF): ....ftypavif / ....ftypavis / ....ftypmif1
  if (
    header[4] === 0x66 &&
    header[5] === 0x74 &&
    header[6] === 0x79 &&
    header[7] === 0x70
  ) {
    const brand = String.fromCharCode(
      header[8],
      header[9],
      header[10],
      header[11]
    );
    if (brand === "avif" || brand === "avis" || brand === "mif1") {
      return "image/avif";
    }
  }

  return null;
}

/**
 * Streams a private temporary Blob directly into Sanity Assets without buffering
 * the entire file in memory, validates binary magic bytes, verifies the created
 * Sanity asset document & byte size, and deletes the temporary Blob only after
 * Sanity verification succeeds.
 */
export async function streamPrivateBlobToSanity(
  ticket: UploadTicketPayload
): Promise<{ asset: ExistingSanityAsset; tempCleanup: TempCleanupResult }> {
  const blobResult = await get(ticket.pathname, {
    access: "private",
    useCache: false,
  });

  if (!blobResult || blobResult.statusCode !== 200 || !blobResult.stream) {
    throw new UploadError(
      "El archivo temporal no se encontró en el almacenamiento privado.",
      404
    );
  }

  const blobSize = blobResult.blob.size;
  if (blobSize <= 0 || blobSize > MAX_UPLOAD_BYTES) {
    await blobResult.stream.cancel().catch(() => {});
    await del(ticket.pathname).catch(() => {});
    throw new UploadError(
      "El archivo temporal excede el límite permitido de 40 MB o está vacío.",
      413
    );
  }

  // Read only the leading header bytes to verify actual image magic bytes
  const reader = blobResult.stream.getReader();
  const initialChunks: Uint8Array[] = [];
  let initialBytes = 0;

  while (initialBytes < 32) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value && value.byteLength > 0) {
      initialChunks.push(value);
      initialBytes += value.byteLength;
    }
  }

  const headerBuf = new Uint8Array(Math.min(initialBytes, 64));
  let offset = 0;
  for (const chunk of initialChunks) {
    const take = Math.min(chunk.byteLength, headerBuf.byteLength - offset);
    if (take > 0) {
      headerBuf.set(chunk.subarray(0, take), offset);
      offset += take;
    }
    if (offset >= headerBuf.byteLength) break;
  }

  const detectedMime = detectImageMimeFromMagicBytes(headerBuf);
  if (!detectedMime) {
    await reader.cancel().catch(() => {});
    await del(ticket.pathname).catch(() => {});
    throw new UploadError(
      "El contenido binario del archivo no corresponde a una imagen válida (JPEG, PNG, WebP o AVIF).",
      415
    );
  }

  // Stream leading header chunks + remaining Private Blob stream directly to Sanity's
  // HTTP Assets API using Node/Web ReadableStream with duplex: "half" (zero full-file buffering).
  const uploadStream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for (const chunk of initialChunks) {
          controller.enqueue(chunk);
        }
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength > 0) {
            controller.enqueue(value);
          }
        }
        controller.close();
      } catch (err) {
        controller.error(err);
      } finally {
        reader.releaseLock();
      }
    },
    cancel() {
      return reader.cancel().catch(() => {});
    },
  });

  const sanityToken = process.env.SANITY_API_WRITE_TOKEN;
  if (!sanityToken) {
    throw new UploadError("Sanity write token no configurado.", 503);
  }

  const sanityUploadUrl = `https://${projectId}.api.sanity.io/v${apiVersion}/assets/images/${dataset}?filename=${encodeURIComponent(ticket.filename)}`;
  const sanityRes = await fetch(sanityUploadUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${sanityToken}`,
      "Content-Type": detectedMime,
      "Content-Length": String(blobSize),
    },
    body: uploadStream,
    // Required by Node.js undici fetch when streaming a ReadableStream body
    ...({ duplex: "half" } as Record<string, unknown>),
  });

  if (!sanityRes.ok) {
    const errText = await sanityRes.text().catch(() => "");
    console.error(`Sanity asset upload HTTP ${sanityRes.status}:`, errText.slice(0, 300));
    throw new UploadError(
      "Sanity rechazó la carga de la imagen original.",
      sanityRes.status >= 400 && sanityRes.status < 500 ? 400 : 502
    );
  }

  const sanityUploadData = (await sanityRes.json()) as {
    document?: { _id?: string };
  };
  const uploadedAssetId = sanityUploadData.document?._id;
  if (!uploadedAssetId) {
    throw new UploadError(
      "Sanity no devolvió un identificador de asset válido.",
      502
    );
  }

  // Verify the resulting Sanity asset document via strongly-consistent getDocument()
  // (avoids GROQ query index eventual-consistency lag right after upload).
  const rawClient = getSanityRawWriteClient();
  const doc = await rawClient.getDocument<{
    _id: string;
    url?: string;
    originalFilename?: string;
    size?: number;
    metadata?: {
      dimensions?: { width?: number; height?: number };
      lqip?: string;
    };
  }>(uploadedAssetId);

  const width = doc?.metadata?.dimensions?.width;
  const height = doc?.metadata?.dimensions?.height;

  if (
    !doc ||
    !doc.url ||
    !width ||
    !height ||
    doc.size !== blobSize
  ) {
    throw new UploadError(
      "La verificación del asset creado en Sanity no coincidió con el archivo original.",
      502
    );
  }

  const verifiedAsset: ExistingSanityAsset = {
    _id: doc._id,
    url: doc.url,
    originalFilename: doc.originalFilename ?? ticket.filename,
    width,
    height,
    lqip: doc.metadata?.lqip,
    size: doc.size,
    referenceCount: 0,
  };

  // Delete temporary private Blob ONLY AFTER Sanity verification succeeds.
  // Cleanup failures are reported separately without failing the successful upload.
  let tempCleanup: TempCleanupResult = { deleted: true };
  try {
    await del(ticket.pathname);
  } catch (err) {
    const reason =
      err instanceof Error ? err.message : "Error al eliminar el blob temporal.";
    console.error(`Temporary blob cleanup failed for ${ticket.pathname}:`, reason);
    tempCleanup = { deleted: false, error: reason };
  }

  return { asset: verifiedAsset, tempCleanup };
}

/**
 * Deletes abandoned temporary uploads under tmp-admin-uploads/ older than maxAgeMs.
 */
export async function cleanupStaleTempBlobs(
  maxAgeMs: number = STALE_BLOB_MAX_AGE_MS
): Promise<{ checked: number; deleted: number; failed: number }> {
  if (!isBlobStagingConfigured()) {
    return { checked: 0, deleted: 0, failed: 0 };
  }

  const cutoff = Date.now() - maxAgeMs;
  const listed = await list({ prefix: TEMP_UPLOAD_PREFIX, limit: 100 });
  const stalePaths = listed.blobs
    .filter((b) => new Date(b.uploadedAt).getTime() <= cutoff)
    .map((b) => b.url);

  if (stalePaths.length === 0) {
    return { checked: listed.blobs.length, deleted: 0, failed: 0 };
  }

  try {
    await del(stalePaths);
    return {
      checked: listed.blobs.length,
      deleted: stalePaths.length,
      failed: 0,
    };
  } catch (err) {
    console.error(
      "Stale temporary blob sweep failed:",
      err instanceof Error ? err.message : "Unknown error"
    );
    return {
      checked: listed.blobs.length,
      deleted: 0,
      failed: stalePaths.length,
    };
  }
}
