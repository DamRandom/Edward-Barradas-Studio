# Edward Barradas Studio — Project Closure Checklist & Dec 15 Update Runbook

**Last Updated:** 2026-12-10  
**Current Baseline:** `next@16.5.1`, `eslint-config-next@16.5.1`, `react@19.2.3`, `react-dom@19.2.3`  
**Related Register:** `docs/security-risk-register.md`

---

## Part A — December 15, 2026 Next.js Security Update Procedure

Do **not** install canary, beta, or release-candidate (`-canary`, `-beta`, `-rc`) versions. Do **not** run `npm audit fix --force`. Execute these steps only after the official Next.js December 15, 2026 security advisories and patched `16.5.x` release are published:

1. **Review the official Next.js security announcement** on `nextjs.org/blog` and GitHub Security Advisories.
2. **Identify all affected versions and features** across the 10 Next.js advisories (8 High, 1 Medium, 1 Low).
3. **Determine the exact patched `16.5.x` version** (e.g., `16.5.2`) for both `next` and `eslint-config-next`.
4. **Assess project impact** against features used in this repository:
   - `proxy.ts` (Next.js 16 Middleware/Proxy for `/admin/:path*`)
   - App Router RSC & ISR (`revalidate: 3600`, `revalidateTag`, `revalidatePath`)
   - Image Optimization (`next/image` local fallbacks + custom `sanityImageLoader`)
   - Route Handlers (`/api/admin/**`, `/api/revalidate`)
   - `next.config.ts` security headers
5. **Update exact versions consistently:**
   ```bash
   npm install next@16.5.<PATCH>
   npm install -D eslint-config-next@16.5.<PATCH>
   ```
6. **Verify `package-lock.json` and peer compatibility:**
   ```bash
   npm ls next react react-dom
   ```
   Confirm no React (`19.2.3`), `next-sanity`, or `sanity` peer conflicts were introduced.
7. **Run full local verification suite:**
   ```bash
   npx next build --webpack
   npx tsc --noEmit
   npm run lint
   npm audit --omit=dev
   npm audit
   ```
8. **Verify runtime security & functional regression** against local `next start` (`NODE_ENV=production`):
   - HTTP security headers (`HSTS`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options: SAMEORIGIN` globally and `DENY` on `/admin/:path*`).
   - Authentication (`/admin` unauthenticated `307` → `/admin/login`, `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow`, `/api/admin/**` → `401`, missing CSRF Origin → `403`).
   - `/studio` returns `200` and loads without `@sanity/vision` in production.
   - Public `/` and `/gallery` images load cleanly from `cdn.sanity.io` and local fallbacks.
   - Sanity read/write and Blob-to-Sanity upload pipeline remain intact.

---

## Part B — Vercel Integration Security Checklist (User Manual Action Only)

The December 15, 2026 announcement includes **1 Medium-severity vulnerability** in Vercel's Next.js integration. Because Vercel settings are managed exclusively by the project owner:

1. **Wait for the official December 15, 2026 advisory** before changing any Vercel configuration.
2. Once published, review the Vercel advisory in the official Next.js/Vercel security notice and check in the Vercel Dashboard whether any manual action is required:
   - [ ] Confirm whether Vercel automatically mitigated the integration issue at the platform layer or requires a **redeployment** on the patched `next@16.5.x` build.
   - [ ] Confirm whether any Vercel project setting (Fluid Compute, Skew Protection, Deployment Protection, Build & Output Settings, or Firewall/Headers) requires adjustment per the advisory.
   - [ ] Confirm Private Blob Store (`edward-barradas-studio-blob`, `IAD1`) access remains **Private** and all required server-only environment variables remain configured (never exposed as `NEXT_PUBLIC_*`).
   - [ ] Trigger a **Preview deployment** first, verify the advisory mitigation and acceptance checks below, and only then promote to **Production**.

---

## Part C — Final Project Closure Checklist

Project closure requires every item below to be checked off with verified evidence.

### 1. Security
- [x] Critical npm vulnerabilities resolved (`2 → 0` in `npm audit` and `npm audit --omit=dev`).
- [x] Remaining High npm vulnerabilities (`6`) analyzed for runtime reachability and explicitly documented with mitigations in `docs/security-risk-register.md`.
- [x] Remaining Moderate npm vulnerabilities (`13`) documented in `docs/security-risk-register.md`.
- [x] Production HTTP security headers configured in `next.config.ts` and verified live.
- [x] `@sanity/vision` restricted to development mode in `sanity.config.ts`.
- [x] Single-admin auth architecture (`private.admin-credentials`, `crypto.scrypt`, `sessionVersion`, CSRF, rate limiting, Private Vercel Blob staging) preserved intact.
- [ ] **BLOCKER:** December 15, 2026 Next.js `16.5.x` security patch installed and verified locally.
- [ ] **BLOCKER:** December 15, 2026 Vercel Next.js integration advisory reviewed and addressed manually by the user (if action is required).

### 2. Technical Quality
- [x] `npx tsc --noEmit` passes (0 errors).
- [x] `npm run lint` passes (0 errors, 0 warnings).
- [x] `npx next build --webpack` passes (`22/22` static/SSG pages + dynamic routes).
- [x] Residual dependency audit reviewed and documented (`docs/security-risk-register.md`).
- [x] Automated/regression verification passes (`19/19` live HTTP header/auth/SEO checks; `23/23` non-destructive password-change & session-invalidation tests from Phase 2B.6A).
- [ ] Re-run all checks above after applying the December 15 Next.js patch.

### 3. Functional Acceptance (Admin & Studio)
- [ ] **Dashboard (`/admin`):** Live counts match Sanity collections, photos, Instagram posts, and Site Settings.
- [ ] **Collections CRUD (`/admin/collections`, `/admin/collections/[id]`):** Create, edit metadata, replace cover, reorder photos, edit date/tags, remove photo, delete collection, `my choice` slot-3 protection, and `409` conflict handling verified.
- [ ] **Bulk Image Uploads (`/admin/photos` & `AssetPickerModal`):** Multi-file drag-and-drop, progress tracking, attachment to collection, and existing asset picker verified.
- [ ] **Site Settings (`/admin/settings`):** Update Hero / About Portrait / About Background, verify `/` revalidation, restore local fallback, verify old unreferenced asset cleanup.
- [ ] **Instagram CRUD & Ordering (`/admin/instagram`):** Create, edit URL/image, toggle active, reorder (`publishedAt` swap), delete, and verify `/` displays up to 8 active posts.
- [ ] **Account Password Change (`/admin/account`):** First-login bootstrap of `private.admin-credentials`, password rotation, immediate rejection of old password, and login with new password verified.
- [ ] **Session Invalidation:** Existing session cookies immediately fail closed (`307` / `401`) after password change.
- [ ] **Logout:** Clears `eb_admin_session` cookie and redirects to `/admin/login`.
- [ ] **`/studio` Fallback:** Accessible in Preview/Production with Vision tool hidden in production.

### 4. Vercel Preview Acceptance (Mandatory Before Production Promotion)
- [ ] **BLOCKER:** Changes committed to Git and deployed to a **Vercel Preview** environment (user-managed).
- [ ] **BLOCKER:** Small image upload (`< 2 MB`) succeeds end-to-end on Vercel Preview.
- [ ] **BLOCKER:** Large original image upload (~`35–40 MB`) succeeds end-to-end on Vercel Preview within Fluid Compute + `maxDuration = 60` limits.
- [ ] **BLOCKER:** Multi-file concurrent batch upload succeeds with real per-file progress.
- [ ] **BLOCKER:** Upload cancellation and failed-upload retry behave cleanly without creating duplicate Sanity assets.
- [ ] **BLOCKER:** Sanity asset verification confirms exact dimensions, original file size, and availability in the admin picker.
- [ ] **BLOCKER:** Temporary Blob cleanup confirmed in private store `edward-barradas-studio-blob` (`IAD1`) after Sanity commit.
- [ ] Public website regression verified on Preview (`/` and `/gallery`, ISR revalidation, `/robots.txt`, `/sitemap.xml`, Open Graph tags, `"Disponible para Nuevos Proyectos"`).
- [ ] Mobile and desktop visual inspection completed on Preview, including `Lightbox.tsx` under **OS Dark Mode**, keyboard navigation, and Lighthouse check.
