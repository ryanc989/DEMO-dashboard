# AGENTS.md

## Project overview
- Frontend dashboard app built with Vue 3 + Vite + Pinia + Naive UI + Tailwind.
- Charts are in migration: legacy ECharts + new ApexCharts coexist.
- Backend data comes from Firebase Cloud Functions (region: `asia-east1`) and Firebase services (Auth / Firestore / Storage).
- App is single-route (`/`) with tabbed views kept alive via `v-show` (state must persist across tab switches).

## Repository structure
- `src/`
  - `views/` app-level views (`DashboardView.vue`, `LoginView.vue`)
  - `components/views/` feature views + their local components
    - `SalesView/`, `MarketView/`, `MarketingView/`, `ProductView/`, `MetaRawView/`, `GoogleAdsView/`
  - `composables/` cross-view logic hooks (`useSalesLogic`, `useGoogleAdsLogic`, etc.)
  - `stores/` shared state (`dashboard.js`, `dataSources.js`, `auth.js`, `navigation.js`)
  - `utils/` shared computation and normalization (`periodCalculations.js`, `constants.js`, `dataProcessor.js`)
  - `router/index.js` auth init + routing guard
- `functions/` Firebase Cloud Functions (Node 22, CommonJS)
- `scripts/` local data sync / validation scripts
- `public/data/` cached data artifacts (do not edit manually)

## Setup / development environment
- Node.js required (functions specifies Node `22`; keep local Node compatible).
- Install deps at repo root: `npm install`
- Functions dependencies are in `functions/` (install there only when backend work is needed).
- Local frontend dev server: Vite default `http://localhost:5173`

## Build commands
- `npm run dev` — start dev server
- `npm run build` — production build
- `npm run preview` — preview build output
- `npm run update-data` — fetch Google Sheets to local JSON
- `npm run upload-data` — upload JSON to Firebase Storage
- `npm run verify-data` — validate data quality
- `npm run verify-data:ci` — CI-style validation window/tolerance

## Testing instructions
- Main test command: `npm test` (Vitest, node environment)
- Watch mode: `npm run test:watch`
- Single file example: `npx vitest run src/utils/calculations.test.js`
- Minimum verification after non-trivial changes:
  1. `npm run build`
  2. `npm test`
  3. Manually confirm affected charts render correctly

## Code style / conventions
- Keep changes minimal and scoped to requested behavior.
- Respect data flow boundaries:
  - Fetch/transform raw data: `stores/` or `utils/`
  - Derived display logic + chart options: `composables/`
  - Rendering only: `components/views/`
- View components must stay thin coordinators; avoid business/data transformation logic in views.
- Sub-components must not directly access Pinia stores; parent view passes props.
- Avoid monolithic files: `.vue` files should not exceed ~400 lines; split into local components/composables.
- Chart conventions:
  - New charts should use ApexCharts.
  - ECharts still exists in specific modules; if touched, ensure proper lifecycle cleanup (`dispose`) and resize handling.
  - Pie/Donut legends must include percentage values (not label-only).

## Editing rules
- Before touching shared core modules, make a short plan first (impact is cross-view):
  - `src/stores/dataSources.js`
  - `src/stores/dashboard.js`
  - `src/utils/periodCalculations.js`
  - `src/utils/constants.js` (`CHANNEL_MAP`)
  - `src/utils/dataProcessor.js`
  - `src/stores/navigation.js`, `src/stores/auth.js`
- Do not parallelize independent edits when shared core modules or cross-view contracts are involved.
- Keep `CHANNEL_MAP` consistency between frontend and `functions/index.js` when channel normalization changes.
- Geographic normalization is mandatory:
  - backend: `parseAddress()`
  - frontend: `standardCity` / `standardDistrict`
  - never use raw address strings as map/group keys.

## Security / secrets
- Never modify or expose sensitive files/secrets unless explicitly requested:
  - `.env` (root), `functions/.env`
  - `google-credentials.json`
  - cached files under `public/data/`
- Do not alter authentication/security boundaries without explicit instruction:
  - Auth validation logic
  - `requireFirCorpUser()`
  - `x-sync-secret` handling
- Never log or commit secret values/tokens/credentials.

## Task completion checklist
- Confirm requested behavior and impacted modules.
- Keep edits limited to directly relevant files.
- Validate architecture boundaries (store/composable/view split).
- Run `npm run build` and `npm test` for non-trivial changes.
- Verify UI behavior manually for changed views/charts.
- Summarize:
  - changed files
  - what changed
  - how verified
  - remaining risks/assumptions

## Demo / Staging Safety Rules
- This repository is a demo/staging clone. Treat production resources as forbidden.
- Forbidden Firebase projects for this repo: `fd-dashboard-c`, `fir-overview-44ffe`.
- Never restore hardcoded production Cloud Functions URLs in frontend stores/composables.
- Default data mode must remain mock/seed unless explicitly requested by the user.
- Use `public/mock-data/` (and existing `public/mock-*.json`) as demo data entry points.
- Do not run or enable workflows/scripts that fetch production Google Sheets or upload to production buckets.

## Directory-specific notes
- `src/components/views/GoogleAdsView/`
  - Depends on 3 composables:
    - `useGoogleAdsLogic` (fetch/date/account/filter/refresh cooldown)
    - `useGoogleAdsComparison` (current vs previous period deltas)
    - `useGoogleAdsHealth` (traffic-light scoring/anomalies)
- `src/components/views/ProductView/`
  - `estimates` tab uses `useMonthlyEstimatesLogic.js`
  - local `extractCode()` intentionally supports hyphenated codes (e.g. `BH-001`) and is separate from shared utility.
- `src/components/views/MetaRawView*` + `src/composables/useMetaRawLogic.js`
  - Uses layered caching and campaign-type fallback classification for old cache shapes.
- `functions/`
  - Runtime is CommonJS + Node 22; avoid frontend-style ESM assumptions here.
