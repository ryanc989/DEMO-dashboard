# CLAUDE.md

This file provides guidance to Claude Code when working with code in this repository.

---

## AI Workflow

**Explore → Implement → Verify**: For non-trivial tasks, read relevant files and trace data flow before writing code; verify architectural consistency after.

**Data-First**: Confirm JSON shape / data schema before writing UI logic. If unclear, read the Cloud Function or an existing consumer first.

**Plan Before Action**: For changes touching a store, composable, or period-calculation system, outline the plan and get approval before writing code.

**One Question Rule**: If ambiguous, ask ONE clarifying question. Do not guess and implement.

**Logic First**: Briefly explain data flow and approach before outputting code.

**Update Memory**: After completing a task, update agent memory if new architectural patterns, constraints, or channel-mapping rules are discovered.

**Subagent Delegation**: Main agent acts as coordinator only — dispatch to specialized agents based on task type to protect context and reduce errors.

**Dispatch rules by task type:**

| Task | Agent |
|------|-------|
| Locating files / tracing architecture / "where is X" (needs >3 searches) | `Explore` |
| Any change touching a Shared Core Module OR spanning >2 files | `Plan` first, then implement |
| New View / new composable / feature spanning >2 files | `focused-implementer` |

**code-review (conditional — not after every change):**
- **Trigger**: new composable created · new Vue component created · changes span ≥2 files · any Shared Core Module modified
- **Skip**: single-file bug fix · text / label / style-only changes

**Delegation constraints:**
- **Before delegating**: lock file ownership (no shared write targets) and confirm shared interfaces / props API
- **Never parallelise** if any subtask touches a Shared Core Module or cross-view API contract is undefined
- **Subagent report format**: changed files · implementation summary · open issues — nothing more
- **After subagents**: main agent reconciles drift, runs `npm run build` + `npm test`, verifies chart rendering in-browser

---

## Coding Rules

**Minimal Footprint**: Only modify files directly related to the task.

**Respect the Flow**: Data-fetching / transformation → `src/stores/` or `src/utils/`. Derived state and chart options → `src/composables/`. UI rendering only → `src/components/views/`.

**Security Boundaries**: Never alter Auth validations, `requireFirCorpUser()`, or `x-sync-secret` in Cloud Functions unless explicitly instructed.

**Do Not Touch**: `.env`, `google-credentials.json`, `public/data/` cache files.

**Geographic Data**: All geo data must use `parseAddress()` (backend) or `standardCity`/`standardDistrict` (frontend). Never use raw address strings as Map keys — 臺/台 variants and extra whitespace cause data splits.

**Chart Library**:
- **ECharts (not yet migrated)**: `ProductView` (ComparisonOverview, ProductAnalysisCard), `MarketView` (MarketRankingCard, CityDetailCard), `MarketingView/AdDetailTable`, `SalesView.vue`. Requires `dispose()` on `onBeforeUnmount`, `resize()` wired to window resize.
- **ApexCharts (migrated + all new charts)**: Declarative `<apexchart :options :series>` — no `dispose()` or manual `resize()`. For `v-show` compat: `ResizeObserver` detecting width 0→non-zero must call `chartRef.value?.chart?.updateOptions({}, false, false)`.

---

## Chart UI Conventions

**Pie/Donut legend must show values** — format: `MOMO 46.3%`. Never text-only labels.
- ApexCharts: `legend.formatter: (label, opts) => \`\${label}  \${opts.w.globals.seriesPercent[opts.seriesIndex][0].toFixed(1)}%\``
- ECharts: `legend.formatter: name => \`\${name}  \${percent}%\`` (look up value from data)

---

## Anti-Patterns

- **No monolithic files**: `.vue` files must never exceed 400 lines. Mandatory split beyond that.
- **No logic in View components**: No data transformation, business logic, or chart config in views. Belongs in composables.
- **No Store access from child components**: Sub-components receive data only via props from the parent view.

---

## Standard Pattern

1. **Extract all logic** → `src/composables/use[Name]Logic.js`
2. **One UI block = one component** → view's `components/` subfolder
3. **Parent view is coordinator only** — wire composable outputs to child props, nothing more

---

## Commands

```bash
npm run dev          # dev server at http://localhost:5173
npm run build        # production build
npm test             # run tests (vitest)
npm run update-data  # Google Sheets → local JSON
npm run upload-data  # upload JSON to Firebase Storage
npx vitest run src/utils/calculations.test.js  # single test file
```

---

## Architecture

**Stack**: Vue 3 (Composition API) + Vite + Pinia + Naive UI + ECharts + ApexCharts (migration in progress) + Tailwind CSS + Firebase (Auth, Firestore, Storage)

**App Shell**: Single route `/` — `DashboardView.vue` holds all six views in `v-show` (not `v-if`) to preserve state and avoid re-fetch on tab switch. Router guard at `src/router/index.js` initialises Firebase Auth once.

**Data Flow**:
```
Cloud Functions (asia-east1)  →  useDataSourcesStore.memoFetch()  →  view composables  →  charts
```
Main endpoints: `getSales`, `getMarketing`, `getEstimates`, `getMetaRaw` (+ Meta history/archive functions), `getGoogleAds`. `refreshAll()` clears cache + increments `refreshKey`; each view `watch`es `refreshKey` to reload.

**Shared Core Modules** — cross-view impact; never modify without plan approval; never assign to parallel subagents:
- `useDataSourcesStore` — raw fetch + in-memory dedup cache (5-min TTL)
- `useDashboardStore` — shared date range + channel; `activePeriods`, `p1DateRange` getters
- `periodCalculations.js` — all MoM/YoY logic; computes P1 (current), P2 (MoM prior), P3 (YoY prior)
- `constants.js` — `CHANNEL_MAP` for channel normalisation (also mirrored in `functions/index.js` — must sync manually)
- `dataProcessor.js` — `normalizeChannelName()` + address parsing
- `useNavigationStore` — cross-view navigation requests; `useAuthStore` — Firebase Auth state

**View Composables**:
- SalesView → `src/composables/useSalesLogic.js`
- MarketView → `src/components/views/MarketView/useMarketLogic.js`
- MarketingView → `src/components/views/MarketingView/useMarketingLogic.js`
- ProductView → `src/components/views/ProductView/useProductLogic.js`
- MetaRawView → `src/composables/useMetaRawLogic.js`
- GoogleAdsView → three composables (see Google Ads specifics below)

**MetaRaw specifics**: Two-layer cache (frontend 5-min + Storage 5-min). Date range driven by preset or historical month archive — not a fixed window. First live call ~15–30 s. Campaign type filter (`all` / `ecommerce` / `awareness`) with frontend fallback `classifyCampaign()` for old cached data. Audience insights tab powered by `rawAgeGender` + `rawPlatform` from Cloud Function; charts built in `useMetaRawLogic.js` and rendered by `AudienceAgeGenderChart.vue` / `PlatformBreakdownChart.vue`.

**ProductView specifics**: Two tabs (`analysis` / `estimates`). The `estimates` tab uses `useMonthlyEstimatesLogic.js` — its `extractCode()` supports hyphens (`BH-001`) and is intentionally separate from the shared `extractProductCode` utility.

**Google Ads specifics**: Three composables with clear separation of concerns:
- `useGoogleAdsLogic.js` — data fetch (`fetchGoogleAds` / `fetchGoogleAdsForce`), date preset + custom range, aggregation by campaign and ad-group, account filter, 10-min force-refresh cooldown (persisted in `localStorage`).
- `useGoogleAdsComparison.js` — receives `(campaignDailyRaw, activeDateRange)`. Computes equal-length previous period; aggregates current vs. previous; exposes `campaignsWithDelta` + `accountsWithDelta` with `_delta` percentage changes for each KPI.
- `useGoogleAdsHealth.js` — receives `campaignsWithDelta`. Applies traffic-light scoring (green / yellow / red) per dimension (reach = CPM+CTR, click = CPC, conversion = CPA+轉換次數, ROAS). Rolls up to account-level `accountHealthList`. Emits `anomalies[]` for campaigns with spend > NT$500 where any dimension is yellow/red.

Four tabs: 健康摘要 (`HealthTab.vue`) · 問題診斷 (`DiagnosisTab.vue`) · 趨勢分析 (`TrendTab.vue`) · 全表明細 (`DetailTab.vue`). All tabs share the inline `InfoBar` component defined in `GoogleAdsView.vue` — it renders preset buttons, date picker, optional account selector, and force-refresh button with countdown.

ROAS colour thresholds for Google Ads: ≥3 green / ≥1 yellow / >0 red / 0 gray (different from Meta Ads where threshold is ≥2 green).

**Testing**: Vitest in `node` env. Test files co-located. Core tested: `calculateMoM`, `calculateROAS`, `periodCalculations.js`.

---

## Working Principles

- Think before coding. If the request is ambiguous, list assumptions and ask clarifying questions before implementing.
- Prefer the simplest solution that fully solves the task.
- Make precise changes only. Do not refactor unrelated code or make incidental cleanup.
- Turn requests into verifiable outcomes. For bug fixes, reproduce the issue and verify the fix.

## Demo / Staging Guardrails

- This repo is a demo/staging clone. Do not connect to production resources.
- Forbidden Firebase projects in this repo: `fd-dashboard-c`, `fir-overview-44ffe`.
- Never hardcode production Cloud Functions URLs or production bucket/project IDs.
- Keep `VITE_DATA_MODE=mock` as the safe default unless the user explicitly asks for staged live testing.
- Do not modify code to re-enable production Sheets/credentials pipelines by default.

## Project Rules

- Follow the existing code style and file structure.
- Do not introduce new abstractions unless they are clearly needed.
- Keep changes minimal and directly tied to the request.
- Briefly explain what changed and how it was verified.

## When Unsure

- Stop and ask instead of guessing.
- Surface trade-offs when there is more than one reasonable approach.
