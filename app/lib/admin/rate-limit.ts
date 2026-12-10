import { createHash } from "crypto";

const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_TRACKED_IPS = 500;

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

/**
 * Lightweight in-memory failed-login limiter (no external store required).
 * Protects single-node and warm serverless instances; bounded to prevent unbounded memory growth.
 */
const failedAttemptsByIp = new Map<string, RateLimitEntry>();

function getClientIpHash(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const ip =
    forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown";

  return createHash("sha256").update(ip).digest("hex");
}

function pruneExpiredEntries(now: number): void {
  if (failedAttemptsByIp.size < MAX_TRACKED_IPS) return;
  for (const [key, entry] of failedAttemptsByIp.entries()) {
    if (entry.resetAt <= now) {
      failedAttemptsByIp.delete(key);
    }
  }
}

export function checkLoginRateLimit(request: Request): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  const key = getClientIpHash(request);
  const entry = failedAttemptsByIp.get(key);

  if (!entry || entry.resetAt <= now) {
    if (entry) failedAttemptsByIp.delete(key);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (entry.count >= MAX_FAILED_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordFailedLogin(request: Request): void {
  const now = Date.now();
  pruneExpiredEntries(now);

  const key = getClientIpHash(request);
  const existing = failedAttemptsByIp.get(key);

  if (!existing || existing.resetAt <= now) {
    failedAttemptsByIp.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    existing.count += 1;
  }
}

export function clearLoginRateLimit(request: Request): void {
  const key = getClientIpHash(request);
  failedAttemptsByIp.delete(key);
}
