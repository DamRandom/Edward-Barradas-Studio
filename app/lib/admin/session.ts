import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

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
  /** Truncated HMAC of current env credentials so credential rotation invalidates old cookies */
  credHash: string;
}

export interface AdminSession {
  username: string;
  issuedAt: string;
  expiresAt: string;
}

interface AdminEnvConfig {
  username: string;
  password: string;
  secret: string;
}

function getAdminEnvConfig(): AdminEnvConfig | null {
  const username = process.env.ADMIN_USERNAME?.trim();
  const password = process.env.ADMIN_PASSWORD;
  const secret = process.env.ADMIN_SESSION_SECRET;

  if (!username || !password || !secret || secret.length < 32) {
    return null;
  }

  return { username, password, secret };
}

export function isAdminAuthConfigured(): boolean {
  return getAdminEnvConfig() !== null;
}

function sha256Buffer(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

function timingSafeStringMatch(a: string, b: string): boolean {
  return timingSafeEqual(sha256Buffer(a), sha256Buffer(b));
}

function computeCredentialFingerprint(config: AdminEnvConfig): string {
  return createHmac("sha256", config.secret)
    .update(`${config.username.toLowerCase()}:${config.password}`)
    .digest("base64url")
    .slice(0, 22);
}

function signPayload(encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret).update(encodedPayload).digest("base64url");
}

/**
 * Verifies submitted credentials exclusively on the server against
 * ADMIN_USERNAME and ADMIN_PASSWORD using timing-safe comparisons.
 */
export function verifyAdminCredentials(
  submittedUsername: string,
  submittedPassword: string
): { valid: boolean; username?: string } {
  const config = getAdminEnvConfig();
  if (!config) return { valid: false };

  const usernameMatches = timingSafeStringMatch(
    submittedUsername.trim().toLowerCase(),
    config.username.toLowerCase()
  );
  const passwordMatches = timingSafeStringMatch(
    submittedPassword,
    config.password
  );

  if (!usernameMatches || !passwordMatches) {
    return { valid: false };
  }

  return { valid: true, username: config.username };
}

/**
 * Mints a new cryptographically signed session token with a fresh random jti.
 */
export function createSignedSessionToken(
  ttlSeconds: number = SESSION_TTL_SECONDS
): { token: string; session: AdminSession } {
  const config = getAdminEnvConfig();
  if (!config) {
    throw new Error(
      "Missing admin authentication configuration: ADMIN_USERNAME, ADMIN_PASSWORD, and ADMIN_SESSION_SECRET (min 32 chars) are required."
    );
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const expSeconds = nowSeconds + ttlSeconds;

  const payload: AdminSessionPayload = {
    sub: config.username,
    jti: randomBytes(16).toString("base64url"),
    iat: nowSeconds,
    exp: expSeconds,
    credHash: computeCredentialFingerprint(config),
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const signature = signPayload(encodedPayload, config.secret);

  return {
    token: `${encodedPayload}.${signature}`,
    session: {
      username: config.username,
      issuedAt: new Date(nowSeconds * 1000).toISOString(),
      expiresAt: new Date(expSeconds * 1000).toISOString(),
    },
  };
}

/**
 * Verifies a signed session token's HMAC-SHA256 signature, expiration,
 * username, and credential fingerprint.
 */
export function verifySignedSessionToken(token: string | undefined): AdminSession | null {
  if (!token) return null;

  const config = getAdminEnvConfig();
  if (!config) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encodedPayload, providedSignature] = parts;
  if (!encodedPayload || !providedSignature) return null;

  const expectedSignature = signPayload(encodedPayload, config.secret);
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
      typeof payload.credHash !== "string"
    ) {
      return null;
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    if (payload.exp <= nowSeconds || payload.iat > nowSeconds + 60) {
      return null;
    }

    const expectedCredHash = computeCredentialFingerprint(config);
    if (
      !timingSafeStringMatch(payload.sub.toLowerCase(), config.username.toLowerCase()) ||
      !timingSafeStringMatch(payload.credHash, expectedCredHash)
    ) {
      return null;
    }

    return {
      username: payload.sub,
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
 * Reads and cryptographically verifies the current request's admin session cookie.
 */
export async function getCurrentAdminSession(): Promise<AdminSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  return verifySignedSessionToken(token);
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
