# Edward Barradas Studio — Security Risk Register

**Last Updated:** 2026-12-10  
**Scope:** Residual npm dependency vulnerabilities remaining after P0/P1 remediation (`next@16.5.1`, `eslint-config-next@16.5.1`, non-breaking `npm audit fix`) AND Residual Vulnerability Remediation (3 validated targeted `overrides` in `package.json`).  
**Audit Snapshot:** Both `npm audit` and `npm audit --omit=dev` now report **19 vulnerabilities (0 Critical, 6 High, 13 Moderate, 0 Low)** — down from **57 / 54 initially** and **28 after Phase 1**.  
**Evidence Basis:** Full scan of 38 Next.js File Trace (`.nft.json`) manifests, all `.next/server/**/*.js` compiled routes, and all 94 `.next/static/chunks/*.js` client bundles produced by `npx next build --webpack`.

---

## 1. Preserved Security Architecture Baseline

All approved architectural security controls remain unchanged:

- **Single administrator** account (`private.admin-credentials`, server-only `SANITY_API_WRITE_TOKEN`, empirically verified `0` public documents exposed).
- **Password hashing** with Node.js native `crypto.scrypt` (`N=32768, r=8, p=1`, unique 16-byte random salt, timing-safe comparison).
- **Session version & credential fingerprint invalidation** (`sessionVersion` + HMAC `credHash`) verified server-side in `proxy.ts`, `ProtectedAdminLayout`, and `requireAdminApiSession()`.
- **CSRF & same-origin protection** (`validateSameOrigin` enforcing same host and `https:` in production) + **bounded in-memory rate limiting** (5 attempts / 15 min, hard cap 500 keys).
- **Private Vercel Blob staging** (`access: "private"`, signed 15-minute tickets, magic-byte validation, server-side streaming into Sanity Assets, immediate temporary Blob deletion + stale sweep + `ttlDays: 1`).
- **Sanity Assets** as the sole permanent original-image repository (no Redis, no Supabase, no external database).
- **`/studio` preserved** as an operational fallback, with `@sanity/vision` restricted to `process.env.NODE_ENV === "development"`.

---

## 2. Targeted `npm overrides` Applied & Validated

| Override in `package.json` | Before → After | Compatibility Evidence | Vulnerabilities Eliminated |
| :--- | :--- | :--- | :--- |
| `"@sanity/uuid": "^3.0.3"` | `3.0.2` (`uuid@8.3.2`) → `3.0.3` (`uuid@11.1.1`) | Pure patch bump (`3.0.2 → 3.0.3`), already used by `sanity-plugin-media@4.3.6` | **5 Moderate:** `uuid`, `@sanity/uuid`, `@sanity/preview-url-secret`, `@sanity/visual-editing`, `next-sanity` (100% of `next-sanity` advisories cleared) |
| `"@vercel/cli-config": { "zod": "^4.6.7" }` | `zod@4.1.11` → `zod@4.6.7` (deduped to root) | Same Zod v4 major (`4.1 → 4.6`); zero impact on Zod v3 packages | **3 High:** `@vercel/blob`, `@vercel/oidc`, `@vercel/cli-config` (100% of `@vercel/blob` advisories cleared) |
| `"@sanity/runtime-cli": { "adm-zip": "^0.6.1" }` | `adm-zip@0.5.18` → `adm-zip@0.6.1` | Drop-in `0.5 → 0.6` security release; CLI-only package, not bundled in runtime | **1 High:** `adm-zip` (8 advisories cleared) |

---

## 3. Complete Register of All 19 Residual npm Advisories

Every remaining advisory (19 total: **6 High**, **13 Moderate**, **0 Critical**) originates strictly inside **Sanity v4 (`sanity@4.22.1`) and `sanity-plugin-media@4.3.6`** and **cannot be resolved without a breaking major Sanity migration (`sanity@6.x`, `sanity-plugin-media@7.x`)**.

### 3.1 Remaining High-Severity Entries (6 of 19)

| # | Package & Installed Version | Advisory ID(s) / Propagated From | Severity | Dependency Path | Prod / Dev | Bundle & Reachability | Actual Application Exposure | Mitigation in Place & Required Major Migration | Risk Status |
| :-: | :--- | :--- | :---: | :--- | :---: | :--- | :--- | :--- | :--- |
| **1** | `tar@7.5.24` (leaf) | 22 advisories (`GHSA-25mm-r35j-6hgm` … `GHSA-343g-5v7x-x325`) | **High** | `sanity@4.22.1 → @sanity/export@6.2.1 → tar@7.5.24` | Prod (`dependencies`) | **0 hits** in `.nft.json`, `.next/server`, and `.next/static`. | **None in deployed runtime.** CLI `sanity dataset export` only. | Excluded from runtime bundle. Requires major `@sanity/export@7.x` (replaces `tar` with `modern-tar`) / `sanity@6.x` migration. | **Mitigated / Deferred to Sanity v6** |
| **2** | `zod@3.25.76` (leaf, 2 nested copies; root `zod@4.6.7` is patched) | `GHSA-mrhx-c7xc-m3w5` (CVSS 7.5 — Memory exhaustion validating oversized constrained collections) | **High** | 1. `sanity-plugin-media@4.3.6 → zod@3.25.76`<br>2. `sanity@4.22.1 → @sanity/cli → @sanity/codegen@4.22.1 → zod@3.25.76` | Prod (`dependencies`) | **Path 1 IS bundled** in `/studio` client chunks.<br>**Path 2 has 0 hits** (CLI only). | **Client-side `/studio` only.** All `/api/admin/**` server routes use patched root `zod@4.6.7`. Nested Zod v3 executes solely in an authenticated Studio member's browser tab. | Do **not** override Zod v3 with Zod v4 (breaking). Requires major `sanity@6.x` + `sanity-plugin-media@7.x` migration (or retiring `/studio` Media plugin). | **Mitigated / Deferred to Sanity v6** |
| **3** | `@sanity/cli@4.22.1` | Propagated via `@sanity/codegen`, `@sanity/runtime-cli` | **High** | `sanity@4.22.1 → @sanity/cli@4.22.1` | Prod (`dependencies`) | 0 runtime hits. | CLI-only tooling. | Excluded by Next.js file tracing. Resolved by `sanity@6.x`. | **Mitigated / Deferred to Sanity v6** |
| **4** | `@sanity/codegen@4.22.1` | Propagated via `zod@3.25.76` | **High** | `sanity@4.22.1 → @sanity/cli → @sanity/codegen@4.22.1` | Prod (`dependencies`) | 0 runtime hits. | CLI TypeGen tool only. | Excluded from runtime bundle. Resolved by `sanity@6.x`. | **Mitigated / Deferred to Sanity v6** |
| **5** | `sanity@4.22.1` | Propagated via `@sanity/cli`, `archiver`, `i18next`, `node-html-parser`, `rimraf` | **High** | Direct `dependencies` (`sanity@4.22.1`) | Prod (`dependencies`) | Only Studio UI + `i18next` bundled for `/studio`; CLI tools excluded. | Authenticated Studio members only (`/studio`). | `@sanity/vision` restricted to dev; `/studio` member-gated. Requires major `sanity@6.x` migration. | **Mitigated / Deferred to Sanity v6** |
| **6** | `sanity-plugin-media@4.3.6` | Propagated via `zod@3.25.76` | **High** | Direct `dependencies` (`sanity-plugin-media@4.3.6`) | Prod (`dependencies`) | Bundled in `/studio` client chunks. | Authenticated Studio browser UI only. | Studio auth boundary. `sanity-plugin-media@7.1.1` requires `sanity@^6.27.0`. | **Mitigated / Deferred to Sanity v6** |

### 3.2 Remaining Moderate-Severity Entries (13 of 19)

| # | Package & Installed Version | Advisory ID(s) / Propagated From | Severity | Dependency Path | Prod / Dev | Bundle & Reachability | Mitigation & Required Migration | Risk Status |
| :-: | :--- | :--- | :---: | :--- | :---: | :--- | :--- | :--- |
| **7** | `css-what@6.2.2` (leaf) | `GHSA-4x64-245j-54h4`, `GHSA-2xp8-p559-r942`, `GHSA-9j36-46c5-8qff` | **Moderate** | `sanity → node-html-parser → css-select → css-what@6.2.2` | Prod | 0 runtime hits. | Excluded from runtime; requires `sanity@6.x`. | **Mitigated / Deferred** |
| **8** | `glob@10.5.0` & `13.0.7` (leaf) | `GHSA-3g3m-2fjr-6pw4`, `GHSA-qxr8-q827-836c`, `GHSA-c6wh-w8c3-cv3g` | **Moderate** | `sanity → rimraf / archiver-utils / @sanity/import → glob` | Prod | 0 runtime hits. | CLI-only; requires `sanity@6.x`. | **Mitigated / Deferred** |
| **9** | `i18next@23.16.8` (leaf) | `GHSA-6jcc-5g8w-32mx` (CVSS 5.9) | **Moderate** | `sanity → i18next@23.16.8` & `react-i18next → i18next` | Prod | Bundled in `/studio` server & client chunks. | Static Sanity Studio locale bundles only (no attacker-controlled `deepExtend` input); requires `sanity@6.x` (`i18next@26.x` is breaking major). | **Mitigated / Deferred** |
| **10** | `minimatch@9.0.9` & `10.2.6` (leaf) | `GHSA-g3hv-75wg-m249`, `GHSA-c859-jr93-m5j4` | **Moderate** | `sanity → @oclif/core / glob → minimatch` | Prod | 0 runtime hits. | CLI-only; requires `sanity@6.x`. | **Mitigated / Deferred** |
| **11** | `@oclif/core@4.14.0` | Via `minimatch@10.2.6` | **Moderate** | `sanity → @sanity/cli → @sanity/runtime-cli → @oclif/core` | Prod | 0 runtime hits. | CLI-only; requires `sanity@6.x`. | **Mitigated / Deferred** |
| **12** | `@oclif/plugin-help@6.3.0` | Via `@oclif/core` | **Moderate** | `sanity → @sanity/cli → @sanity/runtime-cli → @oclif/plugin-help` | Prod | 0 runtime hits. | CLI-only; requires `sanity@6.x`. | **Mitigated / Deferred** |
| **13** | `@sanity/runtime-cli@12.4.0` | Via `@oclif/core`, `@oclif/plugin-help` *(adm-zip resolved)* | **Moderate** | `sanity → @sanity/cli → @sanity/runtime-cli` | Prod | 0 runtime hits. | CLI-only; requires `sanity@6.x`. | **Mitigated / Deferred** |
| **14** | `archiver@7.0.1` | Via `archiver-utils`, `zip-stream` | **Moderate** | `sanity → archiver` | Prod | 0 runtime hits. | CLI-only; requires `sanity@6.x`. | **Mitigated / Deferred** |
| **15** | `archiver-utils@5.0.2` | Via `glob@10.5.0` | **Moderate** | `sanity → archiver → archiver-utils` | Prod | 0 runtime hits. | CLI-only; requires `sanity@6.x`. | **Mitigated / Deferred** |
| **16** | `css-select@5.2.2` | Via `css-what@6.2.2` | **Moderate** | `sanity → node-html-parser → css-select` | Prod | 0 runtime hits. | Not invoked at runtime; requires `sanity@6.x`. | **Mitigated / Deferred** |
| **17** | `node-html-parser@6.1.13` | Via `css-select` | **Moderate** | `sanity → node-html-parser` | Prod | 0 runtime hits. | Not invoked at runtime; requires `sanity@6.x`. | **Mitigated / Deferred** |
| **18** | `rimraf@5.0.10` | Via `glob@10.5.0` | **Moderate** | `sanity → rimraf` | Prod | 0 runtime hits. | CLI-only; requires `sanity@6.x`. | **Mitigated / Deferred** |
| **19** | `zip-stream@6.0.1` | Via `archiver-utils` | **Moderate** | `sanity → archiver → zip-stream` | Prod | 0 runtime hits. | CLI-only; requires `sanity@6.x`. | **Mitigated / Deferred** |

---

## 4. Scheduled External Tracking — Next.js December 15, 2026 Security Release

| Item | Current Installed Version | Status | Scheduled Date | Scope Announced by Next.js | Risk Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Next.js `16.5.x` Security Patch** | `next@16.5.1` / `eslint-config-next@16.5.1` | Advance notice published; CVEs embargoed until patch day | **2026-12-15** | 10 Next.js vulnerabilities (8 High, 1 Medium, 1 Low) targeting `16.5.x` | **Requires Action on Dec 15 (Blocks Final Closure)** |
| **Vercel Next.js Integration Advisory** | Hosted on Vercel (Hobby + Fluid Compute) | Advance notice published; details embargoed until patch day | **2026-12-15** | 1 Medium-severity vulnerability in Vercel's Next.js integration | **Requires Manual Verification on Dec 15** |
