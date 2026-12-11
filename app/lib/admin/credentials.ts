import { hashPassword } from "@/app/lib/admin/password";
import {
  getSanityRawWriteClient,
  getSanityWriteClient,
  isSanityWriteConfigured,
} from "@/sanity/lib/writeClient";

const DEFAULT_CREDENTIALS_DOC_ID = "private.admin-credentials";

export interface StoredAdminCredentials {
  _id: string;
  _rev: string;
  _type: "adminCredentials";
  username: string;
  passwordHash: string;
  sessionVersion: number;
  createdAt: string;
  updatedAt: string;
}

/**
 * Returns the deterministic private Sanity subpath document ID.
 * Any ID containing a dot (private.*) is enforced as private by Sanity's
 * Content Lake even on public datasets (unauthenticated queries return 0 docs).
 */
export function getAdminCredentialsDocId(): string {
  const override = process.env.ADMIN_CREDENTIALS_DOC_ID?.trim();
  if (override && override.startsWith("private.") && !override.includes("..")) {
    return override;
  }
  return DEFAULT_CREDENTIALS_DOC_ID;
}

export function isBootstrapEnvConfigured(): boolean {
  const username = process.env.ADMIN_USERNAME?.trim();
  const password = process.env.ADMIN_PASSWORD;
  const secret = process.env.ADMIN_SESSION_SECRET;
  return Boolean(username && password && secret && secret.length >= 32);
}

/**
 * Reads the persisted private administrator credential record from Sanity
 * using strongly-consistent getDocument().
 */
export async function getStoredAdminCredentials(): Promise<StoredAdminCredentials | null> {
  if (!isSanityWriteConfigured()) return null;

  const rawClient = getSanityRawWriteClient();
  const docId = getAdminCredentialsDocId();
  const doc = await rawClient.getDocument<StoredAdminCredentials>(docId);

  if (
    !doc ||
    doc._type !== "adminCredentials" ||
    typeof doc.username !== "string" ||
    typeof doc.passwordHash !== "string" ||
    typeof doc.sessionVersion !== "number"
  ) {
    return null;
  }

  return doc;
}

/**
 * Returns the active persisted administrator credentials.
 * On first initialization only, atomically bootstraps the private Sanity record
 * from ADMIN_USERNAME and ADMIN_PASSWORD using createIfNotExists so an already
 * provisioned password is NEVER overwritten on subsequent deployments or requests.
 */
export async function getOrBootstrapAdminCredentials(): Promise<StoredAdminCredentials | null> {
  if (!isSanityWriteConfigured()) return null;

  const existing = await getStoredAdminCredentials();
  if (existing) return existing;

  const bootstrapUsername = process.env.ADMIN_USERNAME?.trim();
  const bootstrapPassword = process.env.ADMIN_PASSWORD;
  if (!bootstrapUsername || !bootstrapPassword) {
    return null;
  }

  const docId = getAdminCredentialsDocId();
  const passwordHash = await hashPassword(bootstrapPassword);
  const now = new Date().toISOString();

  const writeClient = getSanityWriteClient();
  await writeClient.createIfNotExists({
    _id: docId,
    _type: "adminCredentials",
    username: bootstrapUsername,
    passwordHash,
    sessionVersion: 1,
    createdAt: now,
    updatedAt: now,
  });

  return getStoredAdminCredentials();
}

/**
 * Persists a rotated password hash and increments sessionVersion using
 * optimistic concurrency (_rev) so all existing sessions are immediately invalidated.
 */
export async function rotateAdminPassword(params: {
  currentRev: string;
  currentSessionVersion: number;
  newPasswordHash: string;
}): Promise<StoredAdminCredentials> {
  const docId = getAdminCredentialsDocId();
  const writeClient = getSanityWriteClient();
  const nextSessionVersion = params.currentSessionVersion + 1;

  await writeClient
    .patch(docId)
    .ifRevisionId(params.currentRev)
    .set({
      passwordHash: params.newPasswordHash,
      sessionVersion: nextSessionVersion,
      updatedAt: new Date().toISOString(),
    })
    .commit();

  const updated = await getStoredAdminCredentials();
  if (!updated) {
    throw new Error("Failed to read updated administrator credentials.");
  }

  return updated;
}
