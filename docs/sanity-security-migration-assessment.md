# Edward Barradas Studio — Sanity Security Migration Assessment

**Assessment Date:** 2026-12-10  
**Mode:** Strictly read-only architecture and migration assessment (no source, dependency, lockfile, Sanity, Vercel, or Git modifications).  
**Goal:** Evaluate the safest, most maintainable path to address the remaining **19 npm vulnerabilities (0 Critical, 6 High, 13 Moderate)** originating from Sanity v4 and `sanity-plugin-media@4.3.6`.

---

## 1. Current Dependency Architecture

| Package | Installed Version | Role in Repository |
| :--- | :--- | :--- |
| `next` / `eslint-config-next` | `16.5.1` | App Router framework, `proxy.ts`, ISR, Route Handlers |
| `react` / `react-dom` | `19.2.3` | UI runtime (Local Node.js: `v22.15.0`) |
| `sanity` | `4.22.1` | Embedded Sanity Studio at `/studio`, schema types (`defineType`/`defineField`), structure (`structureTool`) |
| `next-sanity` | `11.6.13` | `createClient`, `groq`, and `NextStudio` in `app/studio/[[...tool]]/page.tsx` (no `<SanityLive>`) |
| `@sanity/client` | `^7.22.0` | Content Lake read/write clients (`sanity/lib/client.ts`, `sanity/lib/writeClient.ts`) |
| `@sanity/image-url` | `^1.2.0` | Sanity CDN image URL builder (`sanity/lib/image.ts`) |
| `@sanity/vision` | `4.22.0` | GROQ Vision tool in `/studio` (restricted to `NODE_ENV === "development"` in `sanity.config.ts`) |
| `sanity-plugin-media` | `4.3.6` | Media asset browser plugin mounted via `media()` in `sanity.config.ts` |
| `styled-components` | `6.7.0` | Required peer dependency of Sanity Studio |
| `zod` (root) | `4.6.7` | Patched server-side validation for all `/api/admin/**` routes |
| `@vercel/blob` | `2.9.0` | Private temporary upload staging (0 remaining advisories via override) |

**Active `package.json` Overrides:**
- `"@sanity/uuid": "^3.0.3"` (cleared 5 Moderate `uuid` / `next-sanity` advisories)
- `"@vercel/cli-config": { "zod": "^4.6.7" }` (cleared 3 High `@vercel/blob` advisories)
- `"@sanity/runtime-cli": { "adm-zip": "^0.6.1" }` (cleared 1 High `adm-zip` advisory)

---

## 2. Exact Remaining Vulnerability Paths (19 Total: 6 High, 13 Moderate)

All 19 remaining entries in `npm audit` and `npm audit --omit=dev` originate exclusively inside `sanity@4.22.1` and `sanity-plugin-media@4.3.6`:

### High-Severity Paths (6)
1. **`tar@7.5.24`** (22 advisories: `GHSA-25mm-r35j-6hgm` … `GHSA-343g-5v7x-x325`)
   - Path: `sanity@4.22.1 → @sanity/export@6.2.1 → tar@7.5.24`
   - Confirmed: `@sanity/export@7.1.1` replaces `tar` completely with `modern-tar@^0.8.6`. Furthermore, **`sanity@6.28.2` no longer declares `@sanity/export` as a direct dependency at all**.
   - Override assessment: Forcing `tar@^8.0.2` into `@sanity/export@6.2.1` (`tar@^7.5.2`) crosses a major semver boundary (`7 → 8`) and risks breaking `sanity dataset export` CLI behavior; not recommended.
2. **Nested `zod@3.25.76`** (`GHSA-mrhx-c7xc-m3w5`, CVSS 7.5 — Memory exhaustion validating oversized constrained collections)
   - Path A: `sanity-plugin-media@4.3.6 → zod@3.25.76` (bundled in `/studio` client chunks only; requires Zod v3 APIs).
   - Path B: `sanity@4.22.1 → @sanity/cli@4.22.1 → @sanity/codegen@4.22.1 → zod@3.25.76` (CLI-only, 0 runtime hits; requires Zod v3 APIs).
   - Root `zod@4.6.7` (used by all `/api/admin/**` routes) is already patched. Forcing Zod v4 into Zod v3 consumers is **unsafe** and explicitly prohibited.
3. **Propagated High Parents (4):** `@sanity/cli@4.22.1`, `@sanity/codegen@4.22.1`, `sanity@4.22.1`, `sanity-plugin-media@4.3.6`.

### Moderate-Severity Paths (13)
- `css-what@6.2.2` (`sanity → node-html-parser@6.1.13 → css-select@5.2.2 → css-what@6.2.2`) — 0 runtime hits.
- `glob@10.5.0` & `13.0.7` (`sanity → rimraf@5.0.10 / archiver@7.0.1 → archiver-utils@5.0.2 / @sanity/import@3.38.3 → glob`) — 0 runtime hits.
- `i18next@23.16.8` (`sanity → i18next@23.16.8` & `react-i18next@15.6.1 → i18next`) — bundled in `/studio` with static Studio locale bundles.
- `minimatch@9.0.9` & `10.2.6` (`sanity → @oclif/core@4.14.0 / glob → minimatch`) — 0 runtime hits.
- Propagated Moderate parents (9): `@oclif/core`, `@oclif/plugin-help`, `@sanity/runtime-cli`, `archiver`, `archiver-utils`, `css-select`, `node-html-parser`, `rimraf`, `zip-stream`.

---

## 3. Sanity 6 Compatibility Analysis

> [!IMPORTANT]
> Target **`sanity@6.28.2`** (Sanity 6), **NOT** `sanity@7.0.0` (`latest`). Sanity 7.0.0 requires `react@^19.3.1` and `node >= 22.21`, whereas this project runs `react@19.2.3` and local Node `v22.15.0`.

### Official Migration Path (v4 → v5 → v6) & Peer Compatibility

| Requirement | Sanity `6.28.2` Ecosystem Target | Current Project State | Compatible? |
| :--- | :--- | :--- | :---: |
| **React / React DOM** | `sanity@6.28.2`: `^19.2.2`<br>`@sanity/vision@6.28.2`: `^19.2.2`<br>`sanity-plugin-media@7.1.1`: `^19.2.2`<br>`next-sanity@13.5.2`: `^19.2.3` | `react@19.2.3`, `react-dom@19.2.3` | **YES** (exact match) |
| **Next.js** | `next-sanity@13.5.2`: `^16.0.0-0` | `next@16.5.1` | **YES** |
| **Node.js** | `sanity@6.28.2`: `>=22.12` | Local `v22.15.0`; Vercel Node 22 | **YES** |
| **`styled-components`** | `sanity@6.28.2`: `^6.1.15`<br>`sanity-plugin-media@7.1.1`: `^6.1.15` | `styled-components@6.7.0` | **YES** |
| **`@sanity/client`** | `next-sanity@13.5.2`: `^7.28.0 \|\| ^8.11.0` | `^7.22.0` (needs minor bump to `^7.28.0`) | **YES** (non-breaking minor) |
| **Root `zod`** | `sanity-plugin-media@7.1.1`: `^4.6.7` | `zod@4.6.7` | **YES** (exact match) |

### Codebase Impact Audit
- **Studio Configuration (`sanity.config.ts`, `app/studio/[[...tool]]/page.tsx`):** Uses standard `defineConfig`, `structureTool({ structure })`, `visionTool`, `media()`, and `NextStudio` (`next-sanity/studio`). All APIs remain compatible in Sanity 6 and `next-sanity@13.5.2`.
- **Schemas (`collectionType.ts`, `siteSettingsType.ts`, `instagramPostType.ts`):** Pure `defineType`/`defineField` definitions — zero breaking changes across v4 → v5 → v6.
- **Custom Structure (`sanity/structure.ts`):** Uses `StructureResolver` from `sanity/structure` (`S.list()`, `S.document()`, `S.documentTypeListItem()`) — unchanged in Sanity 6.
- **Clients, Queries, & Image Handling (`sanity/lib/client.ts`, `writeClient.ts`, `queries.ts`, `image.ts`):** Uses `createClient`, `groq`, and `@sanity/image-url`. Does **not** use `<SanityLive>` (the primary breaking change in `next-sanity` v12 → v13, `revalidateSyncTags` → `action`, does not apply).
- **Content Lake, Drafts/Published, & Custom `/admin` Panel:** Sanity Studio major upgrades are client/tooling upgrades only. Content Lake HTTP API (`v2025-10-08`), existing 53 assets, 3 collections, 8 Instagram posts, `siteSettings`, `private.admin-credentials`, `_rev` optimistic concurrency, and all `/api/admin/**` routes remain **100% compatible with zero data migration**.
- **Sanity 6 Behavioral Note:** React Strict Mode is enabled by default in Studio dev mode (`reactStrictMode: true`), and Sanity 6 internally switches Studio dev bundling to Vite 8 (production `/studio` still compiles via Next.js Webpack build).

---

## 4. Media Plugin Replacement Analysis (`sanity-plugin-media@4.3.6` → `7.1.1`)

- **Compatibility with Sanity 6:** Confirmed via npm registry — `sanity-plugin-media@7.1.1` declares `peerDependencies: { sanity: "^6.27.0 || ^7.0.0-0", react: "^19.2.2", react-dom: "^19.2.2", styled-components: "^6.1.15" }`.
- **Zod v3 Elimination:** `sanity-plugin-media@7.1.1` migrates from `zod@^3.25.76` to **`zod@^4.6.7`** (deduping cleanly with our root `zod@4.6.7`).
- **Functionality & Assets:** Preserves the full `/studio` Media Library tab, asset browsing, tagging, and selection; existing `sanity.imageAsset` documents and metadata remain 100% compatible without migration; `sanity.config.ts` continues to register `media()` unchanged.
- **Is `sanity-plugin-media` still needed?** The custom `/admin` panel already provides its own `AssetPickerModal` and `ImageUploaderPanel` (up to 40 MB via Private Vercel Blob staging). However, while `/studio` is explicitly retained as an administrative fallback, keeping `media()` preserves bulk asset browsing inside `/studio`. Removing `sanity-plugin-media` alone (while staying on Sanity v4) only removes **2 of 19** vulnerabilities (leaving 17 inside `sanity@4.22.1`), so removing it is **not** justified on its own.

---

## 5. Comparison of Migration Strategies (Options A, B, and C)

| Dimension | Option A — Keep Sanity v4 | Option B — Upgrade to Sanity `6.28.2` + Plugins | Option C — Retire Studio Plugins on Sanity v4 |
| :--- | :--- | :--- | :--- |
| **Target Packages** | Keep `sanity@4.22.1`, `sanity-plugin-media@4.3.6`, `next-sanity@11.6.13`, `@sanity/vision@4.22.0` | `sanity@6.28.2`, `sanity-plugin-media@7.1.1`, `@sanity/vision@6.28.2`, `next-sanity@13.5.2`, `@sanity/client@^7.28.0` | Remove `sanity-plugin-media` and/or `@sanity/vision`; keep `sanity@4.22.1` |
| **Vulnerabilities Eliminated** | **0 of 19** (19 remain: 6 High, 13 Mod) | **All 19 of 19** (expected **0 Critical, 0 High, 0 Moderate**; also allows removing 2 of 3 npm overrides) | **2 of 19** (17 remain: 5 High, 12 Mod — `tar`, `@sanity/codegen` Zod v3, `i18next`, `css-what`, `glob`, `minimatch` all remain) |
| **Breaking Changes** | None | Major version jumps (`sanity` 4→6, `next-sanity` 11→13, `media` 4→7); requires Node `>=22.12` (already `22.15.0`); no app code breaks identified | Removes Media Library tab in `/studio` (and dev Vision GROQ tab if removed) |
| **Files Likely to Change** | 0 files | `package.json`, `package-lock.json`, `docs/security-risk-register.md` (0 app code files expected) | `package.json`, `package-lock.json`, `sanity.config.ts` |
| **Implementation Complexity** | None | **Low–Moderate** (dependency bump + thorough `/studio` & `/admin` regression test) | Low |
| **Regression Risks** | None (but Sanity v4 ages further behind upstream security patches) | Low–Moderate: Webpack bundling of `/studio` with Sanity 6 / `next-sanity@13` must be verified cleanly | Low, but degrades `/studio` fallback UX for minimal security gain |
| **Existing Sanity Content Compatibility** | 100% compatible | 100% compatible | 100% compatible |
| **Production Data Migration Required?** | **No** | **No** | **No** |

---

## 6. Recommended Strategy

**Recommendation: Option B — Targeted Migration to Sanity `6.28.2` + `sanity-plugin-media@7.1.1` + `@sanity/vision@6.28.2` + `next-sanity@13.5.2` + `@sanity/client@^7.28.0`**, executed in an isolated, approval-gated pass **either right before or right after the December 15 Next.js `16.5.x` security patch** (kept as a separate commit/PR from the Next.js patch for clean rollback).

**Why Option B is technically superior:**
1. **Complete vulnerability resolution without hacks:** Eliminates all 19 remaining vulnerabilities (including `tar@7.5.24`, both nested `zod@3.25.76` copies, `i18next@23.16.8`, `css-what`, `glob`, and `minimatch`) natively through upstream fixes — no unsafe Zod v4 overrides and no breaking `tar@8` overrides.
2. **Exact ecosystem alignment:** Every peer dependency (`react@19.2.3`, `next@16.5.1`, `styled-components@6.7.0`, `zod@4.6.7`, Node `v22.15.0`) already satisfies Sanity `6.28.2` without touching React or Next.js.
3. **Zero content/schema disruption:** No Content Lake migration, no schema changes, and `/studio` + Media Library stay fully preserved.
4. **Why not Option C:** Removing `sanity-plugin-media` on Sanity v4 sacrifices Studio Media Library UX while leaving 17 of 19 vulnerabilities unresolved.
5. **Why not `sanity@7.0.0`:** Requires upgrading React to `^19.3.1` and Node to `>=22.21`, adding unnecessary runtime churn.

---

## 7. Step-by-Step Migration Plan (Pending Explicit Approval)

1. **Create a clean checkpoint** (ensure current work is committed or backed up before modifying dependencies).
2. **Update Sanity packages to exact compatible Sanity 6 versions** (no `--force`, no `sanity@7.0.0`, no beta/canary):
   ```bash
   npm install sanity@6.28.2 @sanity/vision@6.28.2 sanity-plugin-media@7.1.1 next-sanity@13.5.2 @sanity/client@^7.28.0
   ```
3. **Prune obsolete overrides** in `package.json`: remove `"@sanity/uuid"` and `"@sanity/runtime-cli"` overrides (now natively patched in Sanity 6); retain `"@vercel/cli-config": { "zod": "^4.6.7" }` until Vercel updates `@vercel/cli-config`.
4. **Regenerate lockfile cleanly:** `npm install`.
5. **Verify dependency tree & audit:**
   ```bash
   npm ls sanity next-sanity @sanity/client @sanity/vision sanity-plugin-media react react-dom zod
   npm audit --omit=dev
   npm audit
   ```
6. **Verify TypeScript, ESLint, and Webpack production build:**
   ```bash
   npx next build --webpack
   npx tsc --noEmit
   npm run lint
   ```
7. **Run full runtime regression suite** (Section 9) and update `docs/security-risk-register.md` and `docs/project-closure-checklist.md`.

---

## 8. Rollback Strategy

Because the migration touches **only `package.json` and `package-lock.json`** (zero Content Lake schema/document mutations):
1. Restore `package.json` and `package-lock.json` to the pre-migration state (`git checkout -- package.json package-lock.json`).
2. Run `npm ci` to restore the exact Sanity `4.22.1` dependency tree.
3. Re-verify with `npx next build --webpack`, `npx tsc --noEmit`, and `npm run lint`.
- **Recovery time:** `< 3 minutes`, with zero data loss or Sanity dataset rollback required.

---

## 9. Regression Test Plan

1. **Static & Build Checks:** `npx tsc --noEmit`, `npm run lint`, `npx next build --webpack` (confirm `/`, `/gallery`, `/robots.txt`, `/sitemap.xml`, `/studio` SSG, and all 18 `/api/admin/**` routes compile cleanly).
2. **Security Audit:** Confirm `npm audit` and `npm audit --omit=dev` drop from `19` vulnerabilities to `0` (or verify any newly disclosed advisory).
3. **Live `next start` (`NODE_ENV=production`) Verification:**
   - All 19 HTTP checks (security headers, HSTS, OG tags, `/robots.txt`, `/sitemap.xml`, `/admin` 307 + `no-store` + `noindex`, `/api/admin/**` 401/403).
   - `/studio` returns `200`, loads Studio UI cleanly, displays `Site Settings`, `Collections`, `Instagram Posts`, and the `Media` tab without console errors, and hides Vision in production.
4. **Custom `/admin` & Public Sanity Checks (Non-Destructive):**
   - Public `/` and `/gallery` fetch live collections, Instagram posts, and images cleanly via `cdn.sanity.io`.
   - `/admin` login, `private.admin-credentials` verification, session invalidation, Collections/Site Settings/Instagram reads, and Asset Picker continue working unchanged.
   - Live read-only Sanity dataset check confirms 53 original assets, 3 collections, 8 Instagram posts, and `0` public `private.*` docs remain intact.

---

## 10. Risks Requiring Explicit User Approval

1. **Major Version Bump (`sanity` 4 → 6, `next-sanity` 11 → 13, `sanity-plugin-media` 4 → 7):** Although peer dependencies and APIs are verified compatible, major upgrades carry a non-zero risk of subtle Webpack/Studio bundling issues on Windows (`next build --webpack`) that can only be confirmed during implementation.
2. **Node.js `>=22.12` Runtime Requirement:** Verified locally (`v22.15.0`); user must confirm Vercel Project Settings → Node.js Version is set to `22.x`.
3. **Sequencing with December 15 Next.js Security Patch:** Executing Sanity 6 migration and the December 15 Next.js `16.5.x` security patch as **two separate, independently verified passes** is strongly recommended to keep root-cause diagnosis and rollback clean.
4. **Unused `@sanity/icons` Cleanup (Optional):** `@sanity/icons@3.7.4` in `package.json` has zero imports in the repository and can optionally be removed during the same maintenance pass if approved.
