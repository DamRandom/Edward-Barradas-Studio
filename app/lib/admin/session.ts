import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  getOrBootstrapAdminCredentials,
  getStoredAdminCredentials,
  isBootstrapEnvConfigured,
  type StoredAdminCredentials,
} from "@/app/lib/admin/credentials";
import { verifyPassword } from "@/app/lib/admin/password";
import { isSanityWriteConfigured } from "@/sanity/lib/writeClient";

export const ADMIN_SESSION_COOKIE = "eb_admin_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface AdminSessionPayload {
  /** Authenticated administrator username */
  sub: string;
  /** Cryptographically random session nonce (prevents session fixation) */
  jti: string;
  /** Issued-at Unix timestamp (seconds) */
  iat: number;
  /** Expiration Unix timestamp (seconds) */
  exp: number;
  /** Active credential sessionVersion from private.admin-credentials */
  sv: number;
  /** Truncated HMAC of active credentials so password or secret rotation invalidates old cookies */
  credHash: string;
}

export interface AdminSession {
  username: string;
  sessionVersion: number;
  issuedAt: string;
  expiresAt: string;
}

function getSessionSecret(): string | null {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 32) return null;
  return secret;
}

export function isAdminAuthConfigured(): boolean {
  return (
    Boolean(getSessionSecret()) &&
    isSanityWriteConfigured() &&
    isBootstrapEnvConfigured()
  );
}

function sha256Buffer(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

function timingSafeStringMatch(a: string, b: string): boolean {
  return timingSafeEqual(sha256Buffer(a), sha256Buffer(b));
}

function computeCredentialFingerprint(
  creds: Pick<StoredAdminCredentials, "username" | "passwordHash" | "sessionVersion">,
  secret: string
): string {
  return createHmac("sha256", secret)
    .update(
      `${creds.username.toLowerCase()}:${creds.sessionVersion}:${creds.passwordHash}`
    )
    .digest("base64url")
    .slice(0, 22);
}

function signPayload(encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret).update(encodedPayload).digest("base64url");
}

/**
 * Verifies submitted credentials exclusively on the server against the active
 * persisted private Sanity credential record (bootstrapping once from env vars
 * on first initialization).
 */
export async function verifyAdminCredentials(
  submittedUsername: string,
  submittedPassword: string
): Promise<{ valid: boolean; credentials?: StoredAdminCredentials }> {
  const creds = await getOrBootstrapAdminCredentials();
  if (!creds) {
    await verifyPassword(submittedPassword, null);
    return { valid: false };
  }

  const usernameMatches = timingSafeStringMatch(
    submittedUsername.trim().toLowerCase(),
    creds.username.toLowerCase()
  );
  const passwordMatches = await verifyPassword(
    submittedPassword,
    usernameMatches ? creds.passwordHash : null
  );

  if (!usernameMatches || !passwordMatches) {
    return { valid: false };
  }

  return { valid: true, credentials: creds };
}

/**
 * Mints a new cryptographically signed session token bound to the active
 * persisted credential version and fingerprint.
 */
export function createSignedSessionToken(
  creds: Pick<StoredAdminCredentials, "username" | "passwordHash" | "sessionVersion">,
  ttlSeconds: number = SESSION_TTL_SECONDS
): { token: string; session: AdminSession } {
  const secret = getSessionSecret();
  if (!secret) {
    throw new Error(
      "Missing ADMIN_SESSION_SECRET (minimum 32 characters required)."
    );
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const expSeconds = nowSeconds + ttlSeconds;

  const payload: AdminSessionPayload = {
    sub: creds.username,
    jti: randomBytes(16).toString("base64url"),
    iat: nowSeconds,
    exp: expSeconds,
    sv: creds.sessionVersion,
    credHash: computeCredentialFingerprint(creds, secret),
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const signature = signPayload(encodedPayload, secret);

  return {
    token: `${encodedPayload}.${signature}`,
    session: {
      username: creds.username,
      sessionVersion: creds.sessionVersion,
      issuedAt: new Date(nowSeconds * 1000).toISOString(),
      expiresAt: new Date(expSeconds * 1000).toISOString(),
    },
  };
}

/**
 * Verifies cryptographic HMAC-SHA256 signature and timestamp bounds of a token.
 */
function parseAndVerifyTokenSignature(
  token: string | undefined,
  secret: string
): AdminSessionPayload | null {
  if (!token) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encodedPayload, providedSignature] = parts;
  if (!encodedPayload || !providedSignature) return null;

  const expectedSignature = signPayload(encodedPayload, secret);
  const providedBuf = Buffer.from(providedSignature, "utf8");
  const expectedBuf = Buffer.from(expectedSignature, "utf8");

  if (
    providedBuf.length !== expectedBuf.length ||
    !timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const rawJson = Buffer.from(encodedPayload, "base64url").toString("utf8");
    const payload = JSON.parse(rawJson) as Partial<AdminSessionPayload>;

    if (
      typeof payload.sub !== "string" ||
      typeof payload.jti !== "string" ||
      typeof payload.iat !== "number" ||
      typeof payload.exp !== "number" ||
      typeof payload.sv !== "number" ||
      typeof payload.credHash !== "string"
    ) {
      return null;
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    if (payload.exp <= nowSeconds || payload.iat > nowSeconds + 60) {
      return null;
    }

    return payload as AdminSessionPayload;
  } catch {
    return null;
  }
}

/**
 * Verifies a signed session token cryptographically AND validates that its
 * sessionVersion and credential fingerprint match the active private Sanity
 * credential record. Stale sessions from before a password change fail closed.
 */
export async function verifyActiveAdminSession(
  token: string | undefined
): Promise<AdminSession | null> {
  const secret = getSessionSecret();
  if (!secret || !token) return null;

  const payload = parseAndVerifyTokenSignature(token, secret);
  if (!payload) return null;

  try {
    const activeCreds = await getStoredAdminCredentials();
    if (!activeCreds) return null;

    const expectedCredHash = computeCredentialFingerprint(activeCreds, secret);
    if (
      payload.sv !== activeCreds.sessionVersion ||
      !timingSafeStringMatch(
        payload.sub.toLowerCase(),
        activeCreds.username.toLowerCase()
      ) ||
      !timingSafeStringMatch(payload.credHash, expectedCredHash)
    ) {
      return null;
    }

    return {
      username: activeCreds.username,
      sessionVersion: activeCreds.sessionVersion,
      issuedAt: new Date(payload.iat * 1000).toISOString(),
      expiresAt: new Date(payload.exp * 1000).toISOString(),
    };
  } catch {
    return null;
  }
}

export function setSessionCookie(response: NextResponse, token: string): void {
  response.cookies.set(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(ADMIN_SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

/**
 * Reads and verifies the current request's admin session cookie against the
 * active persisted credential record.
 */
export async function getCurrentAdminSession(): Promise<AdminSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  return verifyActiveAdminSession(token);
}

/**
 * Independent server-side authorization guard for all /api/admin/** routes.
 */
export async function requireAdminApiSession(): Promise<
  | { session: AdminSession; errorResponse?: never }
  | { session?: never; errorResponse: NextResponse }
> {
  const session = await getCurrentAdminSession();
  if (!session) {
    return {
      errorResponse: NextResponse.json(
        { error: "No autorizado." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      ),
    };
  }
  return { session };
}
