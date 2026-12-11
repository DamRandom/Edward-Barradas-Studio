import { createHash } from "crypto";

const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_TRACKED_KEYS = 500;

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, RateLimitEntry>();

function getBucketKey(scope: string, request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const ip =
    forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown";

  const ipHash = createHash("sha256").update(ip).digest("hex");
  return `${scope}:${ipHash}`;
}

function pruneExpiredEntries(now: number): void {
  if (buckets.size < MAX_TRACKED_KEYS) return;
  for (const [key, entry] of buckets.entries()) {
    if (entry.resetAt <= now) {
      buckets.delete(key);
    }
  }
  // Enforce hard upper bound even if all entries are still within the active window
  while (buckets.size >= MAX_TRACKED_KEYS) {
    const oldestKey = buckets.keys().next().value;
    if (!oldestKey) break;
    buckets.delete(oldestKey);
  }
}

function checkScopedRateLimit(
  scope: string,
  request: Request
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const key = getBucketKey(scope, request);
  const entry = buckets.get(key);

  if (!entry || entry.resetAt <= now) {
    if (entry) buckets.delete(key);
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

function recordScopedFailure(scope: string, request: Request): void {
  const now = Date.now();
  pruneExpiredEntries(now);

  const key = getBucketKey(scope, request);
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    existing.count += 1;
  }
}

function clearScopedLimit(scope: string, request: Request): void {
  buckets.delete(getBucketKey(scope, request));
}

export function checkLoginRateLimit(request: Request) {
  return checkScopedRateLimit("login", request);
}

export function recordFailedLogin(request: Request): void {
  recordScopedFailure("login", request);
}

export function clearLoginRateLimit(request: Request): void {
  clearScopedLimit("login", request);
}

export function checkPasswordChangeRateLimit(request: Request) {
  return checkScopedRateLimit("password-change", request);
}

export function recordFailedPasswordChange(request: Request): void {
  recordScopedFailure("password-change", request);
}

export function clearPasswordChangeRateLimit(request: Request): void {
  clearScopedLimit("password-change", request);
}
