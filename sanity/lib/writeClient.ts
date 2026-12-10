import { createClient, type SanityClient } from "next-sanity";
import { apiVersion, dataset, projectId } from "../env";

let writeClientInstance: SanityClient | null = null;
let rawWriteClientInstance: SanityClient | null = null;

function assertServerOnly(): void {
  if (typeof window !== "undefined") {
    throw new Error("Sanity write client must never be imported or used in the browser.");
  }
}

export function isSanityWriteConfigured(): boolean {
  assertServerOnly();
  return Boolean(process.env.SANITY_API_WRITE_TOKEN);
}

/**
 * Returns a server-only Sanity client authenticated with SANITY_API_WRITE_TOKEN
 * (Editor permissions required). Never import this module in Client Components.
 */
export function getSanityWriteClient(): SanityClient {
  assertServerOnly();
  if (writeClientInstance) return writeClientInstance;

  const token = process.env.SANITY_API_WRITE_TOKEN;
  if (!token) {
    throw new Error(
      "Missing SANITY_API_WRITE_TOKEN environment variable for server-side Sanity writes."
    );
  }

  writeClientInstance = createClient({
    projectId,
    dataset,
    apiVersion,
    useCdn: false,
    token,
    perspective: "published",
  });

  return writeClientInstance;
}

/**
 * Returns a server-only Sanity write client with `perspective: "raw"` so
 * queries inspect both published documents and Studio drafts (e.g., for safe
 * asset reference counting and draft detection).
 */
export function getSanityRawWriteClient(): SanityClient {
  assertServerOnly();
  if (rawWriteClientInstance) return rawWriteClientInstance;

  const token = process.env.SANITY_API_WRITE_TOKEN;
  if (!token) {
    throw new Error(
      "Missing SANITY_API_WRITE_TOKEN environment variable for server-side Sanity writes."
    );
  }

  rawWriteClientInstance = createClient({
    projectId,
    dataset,
    apiVersion,
    useCdn: false,
    token,
    perspective: "raw",
  });

  return rawWriteClientInstance;
}

/**
 * Detects Sanity HTTP 409 revision-conflict errors triggered by `ifRevisionId`.
 */
export function isRevisionConflictError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const candidate = err as { statusCode?: number; status?: number; message?: string };
  if (candidate.statusCode === 409 || candidate.status === 409) return true;
  if (
    typeof candidate.message === "string" &&
    candidate.message.toLowerCase().includes("revision")
  ) {
    return true;
  }
  return false;
}
