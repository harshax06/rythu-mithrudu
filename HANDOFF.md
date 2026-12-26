# Rythu Mithrudu — Implementation Handoff

**Purpose:** Give the hackathon team one execution plan and a consistent implementation contract.  
**Target:** Guntur district, Andhra Pradesh  
**Time available:** 15 hours  
**Budget:** ₹0  
**Source of truth:** GitHub repository

## 1. Product boundary

Build only the approved MVP:
1. Market price lookup.
2. Seven-day historical price trends when real history exists.
3. Guntur district weather information and warnings.
4. Telugu text assistant grounded in retrieved information.
5. Telugu voice input and text-to-speech where supported by the browser.
6. Sourced advisory cards for Paddy, Chilli, and Tomato.

No login. No trading. No future-price prediction. No disease diagnosis. No invented treatment or pesticide doses.

## 2. Canonical decisions — do not rename

| Item | Decision |
|---|---|
| Product name | Rythu Mithrudu (రైతు మిత్రుడు) |
| State | `Andhra Pradesh` |
| District | `Guntur` |
| Crop codes | `paddy`, `chilli`, `tomato` |
| Language codes | `te`, `en` |
| Currency | `INR` |
| Database tables | `data_sources`, `market_price_observations`, `weather_records`, `advisory_records` |
| Market endpoint | `GET /market-prices` |
| Trend endpoint | `GET /price-trends` |
| Weather endpoint | `GET /weather` |
| Advisory endpoint | `GET /advisories` |
| Assistant endpoint | `POST /assistant` |
| Common status field | `dataStatus` |
| Common retrieval timestamp | `fetchedAt` |
| Demo marker | `isDemo` |
| Source identifier | `sourceId` |

Use the full Edge Function URL prefix:
`https://<project-ref>.supabase.co/functions/v1`

The detailed request and response shapes are in `API_CONTRACT.md`. Do not invent alternate field names in the frontend.

## 3. Team roles

If the team is small, one person can own multiple roles. Keep ownership explicit.

| Role | Responsibility | Deliverable |
|---|---|---|
| Technical architect / integrator | Enforce scope, naming, API and schema consistency; integrate branches | Working end-to-end app |
| Frontend developer | React/Vite screens, Telugu labels, voice controls, loading/error states | Responsive UI |
| Backend developer | Supabase schema and Edge Functions | Contract-compliant endpoints |
| Data/integration owner | Test AGMARKNET/data.gov.in and IMD/Agromet access; verify source records | Provider test notes and source metadata |
| Demo/presentation owner | Prepare test script, screenshots, and honest limitations | Rehearsed demo |

## 4. Ordered implementation checklist

### Stage 0 — Project setup (0–1 hour)

- [ ] Create GitHub repository `rythu-mithrudu`.
- [ ] Create React + Vite project.
- [ ] Create Supabase project on an available free tier.
- [ ] Add `.gitignore` for `node_modules`, build output, `.env`, and local secrets.
- [ ] Add `.env.example` with placeholders only.
- [ ] Confirm app runs locally.
- [ ] Commit the initial scaffold.

**Exit condition:** a clean clone can install dependencies and run the frontend.

### Stage 1 — Database (1–3 hours)

- [ ] Apply the SQL in `DATABASE_SCHEMA.md`.
- [ ] Confirm all four tables exist.
- [ ] Confirm RLS is enabled.
- [ ] Insert only clearly marked demo rows if needed for UI work.
- [ ] Confirm demo rows have `is_demo = true`.
- [ ] Confirm no anonymous write policies exist.

**Exit condition:** schema applies successfully and demo/live records are distinguishable.

### Stage 2 — Verify external data access (in parallel where possible)

#### Market: AGMARKNET / data.gov.in
- [ ] Locate the official dataset/API intended for daily market prices.
- [ ] Confirm API key/access requirements and free-tier limits.
- [ ] Test one query for Guntur district and each supported crop.
- [ ] Record actual response fields, date format, market identifiers, price unit, pagination, and update frequency.
- [ ] Confirm attribution and reuse terms.
- [ ] Save a redacted sample response for adapter development.

#### Weather: IMD
- [ ] Identify the official machine-readable weather product usable for Guntur.
- [ ] Confirm whether the response is district-level or station/forecast-area-level.
- [ ] Record issue time, validity period, units, and warning fields exactly as supplied.
- [ ] Confirm access and reuse terms.

#### Agricultural advisory: IMD Agromet
- [ ] Locate Guntur district advisory bulletins.
- [ ] Confirm whether content is available in Telugu, English, PDF, HTML, or structured data.
- [ ] Record publication date, validity period, crop relevance, and official source URL.
- [ ] Do not manually invent missing advisories.

**Risk:** these integrations require access testing. A dataset landing page is not proof that a usable API is available. If access cannot be verified in time, show an unavailable state or explicitly labelled demo records.

**Exit condition:** each integration is classified as `verified`, `blocked`, or `not attempted`, with evidence and notes.

### Stage 3 — Backend endpoints (3–6.5 hours)

Implement in this order:
- [ ] `GET /market-prices`
- [ ] `GET /price-trends`
- [ ] `GET /weather`
- [ ] `GET /advisories`

For every endpoint:
- [ ] Validate inputs and canonical crop codes.
- [ ] Read normalized database records.
- [ ] Return the exact response structure in `API_CONTRACT.md`.
- [ ] Include `dataStatus`, `fetchedAt`, source metadata, and `isDemo`.
- [ ] Return empty/unavailable states when no verified data exists.
- [ ] Do not replace provider failures with invented values.
- [ ] Test success, empty, stale, invalid-parameter, and provider-error cases.

**Exit condition:** all four read endpoints return contract-compliant JSON.

### Stage 4 — Frontend (6.5–10 hours)

Use Lovable to accelerate initial component generation, then review and integrate the code in GitHub with Antigravity.

Required screens/sections:
- [ ] Header with Rythu Mithrudu name and Telugu-first language.
- [ ] Crop selector for Paddy, Chilli, and Tomato.
- [ ] Market price cards/table with market, observation date, price fields, unit, source, and last update.
- [ ] Historical price section labelled as historical, not predicted.
- [ ] Weather section for Guntur with issue/observation time and validity.
- [ ] Crop advisory cards with official source and publication time.
- [ ] Telugu assistant input and answer area.
- [ ] Loading, no-data, stale, demo, and error states.

Frontend rules:
- [ ] Call Supabase Edge Functions; do not query tables directly.
- [ ] Do not put provider or service-role secrets in frontend code.
- [ ] Do not display a generic “live” badge unless API `dataStatus` is `live`.
- [ ] Show `DEMO DATA — NOT LIVE` for demo content.
- [ ] Never hide source or update timestamps.

**Exit condition:** a farmer can navigate the approved information flow without signing in.

### Stage 5 — Assistant and voice (10–12.5 hours)

#### Text assistant
- [ ] Implement `POST /assistant`.
- [ ] Retrieve matching records before generating a response.
- [ ] Use only bounded retrieved evidence as factual context.
- [ ] Use a free/authorized LLM only if available; otherwise use deterministic templates.
- [ ] Return evidence and limitations.
- [ ] Test questions with no matching evidence.
- [ ] Test that unsupported future prices and pesticide doses are not generated.

#### Browser voice
- [ ] Feature-detect `SpeechRecognition` or `webkitSpeechRecognition`.
- [ ] Set recognition language to `te-IN` where supported.
- [ ] Show recognized text before submission.
- [ ] Feature-detect `speechSynthesis`.
- [ ] Select a Telugu voice only if one is available.
- [ ] Keep typed input usable if permission is denied or the browser lacks support.
- [ ] Do not record or persist microphone audio.

**Exit condition:** text assistant works with or without an LLM; voice either works on the demo device or presents a clear text fallback.

### Stage 6 — Final test and deploy (12.5–15 hours)

- [ ] Test on the actual presentation laptop and browser.
- [ ] Test mobile-width layout.
- [ ] Test all three crops.
- [ ] Test missing market observations.
- [ ] Test trend with fewer than seven days of data.
- [ ] Test weather provider failure and stale data.
- [ ] Test advisory unavailable state for each crop.
- [ ] Test Telugu text entry and font rendering.
- [ ] Test microphone permission denied.
- [ ] Test no Telugu speech voice available.
- [ ] Verify every demo value is labelled.
- [ ] Verify all displayed factual data has source and timestamp.
- [ ] Deploy frontend and Edge Functions.
- [ ] Confirm the deployed app uses the correct Supabase project.
- [ ] Rehearse the demo and keep a fallback script.

**Exit condition:** deployed MVP passes the acceptance checklist and can be demonstrated honestly.

## 5. Frontend integration example

Use one shared API base URL and typed response definitions. Example:

```ts
const SUPABASE_FUNCTIONS_URL =
  `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`;

export async function getMarketPrices(crop: CropCode) {
  const url = new URL(`${SUPABASE_FUNCTIONS_URL}/market-prices`);
  url.searchParams.set("crop", crop);
  url.searchParams.set("district", "Guntur");

  const response = await fetch(url, {
    headers: {
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY
    }
  });

  if (!response.ok) {
    throw new Error(`Market request failed: ${response.status}`);
  }

  return response.json() as Promise<MarketPriceResponse>;
}
```

Define `CropCode`, `DataStatus`, `SourceInfo`, and endpoint response interfaces once in `src/types/api.ts`. Keep the TypeScript types aligned with `API_CONTRACT.md`.

## 6. Environment and Git rules

Frontend `.env.local`:
```env
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

Supabase Function secrets:
```text
AGMARKNET_API_KEY
IMD_API_BASE_URL
LLM_API_KEY
FRONTEND_ORIGIN
```

Only set secrets that are actually required by a verified integration. The LLM secret is optional.

Git rules:
- Commit `.env.example`, never `.env.local`.
- Never commit API keys, service-role keys, tokens, or private credentials.
- Use small commits by stage.
- Keep the five project documents at repository root.
- Review Lovable-generated code before merging; remove unnecessary packages and any unapproved features.

## 7. Required test matrix

| Scenario | Expected result |
|---|---|
| Select Paddy / Chilli / Tomato | Correct canonical crop is sent |
| Valid market records exist | Show exact provider fields, source, observation date, fetched time |
| No market records | Clear unavailable message; no invented price |
| Only demo market records | Prominent `DEMO DATA — NOT LIVE` label |
| Seven-day history has gaps | Show only actual dates; no interpolation |
| No seven-day history | Explain trend unavailable |
| Weather provider returns records | Show source time, validity, and retrieval time |
| Weather provider fails | Show stale verified record or unavailable state |
| Advisory exists | Show source, issue date, language, and content |
| Advisory missing | Show unavailable state for that crop |
| Telugu question has evidence | Telugu answer plus evidence list |
| Question has no evidence | No-evidence response; no unsupported LLM answer |
| Microphone unsupported/denied | Text input remains available |
| Telugu TTS voice missing | Do not claim speech playback; retain text answer |

## 8. Demo walkthrough

Use only actual verified provider data if integrations are working. Otherwise, explicitly announce that the screen is using demo data.

1. Open the deployed app; point out that no login is required.
2. Select Paddy and show market observations, source, observation date, and last fetched time.
3. Open the seven-day history. Explain that only observed dates are plotted and that this is not a price prediction.
4. Select Chilli and Tomato to show crop switching.
5. Open weather and explain the source and validity time of any warning/forecast.
6. Open one crop advisory and point out the official source.
7. Ask a Telugu question whose answer is supported by the visible/retrieved evidence.
8. Demonstrate voice input or, if the browser lacks support, show the text fallback.
9. Demonstrate an unavailable state and explain that the system does not invent prices or forecasts.

## 9. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| AGMARKNET/data.gov.in access or query limitations | No live mandi observations | Test access early; normalize only confirmed fields; show unavailable/demo state honestly |
| IMD endpoint or district coverage unavailable | No reliable Guntur weather result | Verify geographic granularity and source timestamps; do not imply nearby data is district-wide |
| IMD Agromet content not machine-readable | Advisory integration delayed | Use source-linked reviewed content only if permitted; otherwise show unavailable |
| Browser Telugu speech recognition unsupported | Voice demo unavailable | Typed Telugu remains primary fallback |
| Telugu TTS voice missing | No audio response | Display text answer; do not claim audio support |
| LLM key/cost/availability | Assistant generation blocked | Keep LLM optional; deterministic evidence summaries are the fallback |
| Fifteen-hour limit | Incomplete polish | Prioritize schema, API, data truthfulness, and one end-to-end vertical slice |

## 10. Final release checklist

- [ ] Scope matches `REQUIREMENTS.md`.
- [ ] Architecture matches `ARCHITECTURE.md`.
- [ ] Database matches `DATABASE_SCHEMA.md`.
- [ ] API matches `API_CONTRACT.md`.
- [ ] All source integrations are marked verified/blocked/not attempted.
- [ ] No invented factual data is shown.
- [ ] Demo data is labelled everywhere it appears.
- [ ] Sources and last-updated times are visible.
- [ ] No login is required.
- [ ] No non-MVP feature has slipped into the build.
- [ ] GitHub repository and deployment are accessible to the team.

## 11. Stage Progress Log

### Stage 1 — Preserve and Prepare Existing Frontend (Completed — `antigravity-development`)

**Status:** Complete (no Supabase project yet; no SQL migrations, Edge Functions, or live backend calls created)

**Completed work:**
- Created `.env.example` with placeholders only (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
- Created `src/types/api.ts` defining canonical types aligned with `API_CONTRACT.md`: `CropCode`, `LanguageCode`, `DataStatus`, `SourceInfo`, `ApiError`, `ApiErrorResponse`, and exact request/response interfaces for all five approved endpoints.
- Created `src/services/api.ts` with `isApiConfigured`, `buildFunctionUrl`, `ApiClientError`, `parseApiErrorResponse`, client-side request validation, safe `CONFIG_MISSING` handling when env vars are absent, and typed helpers for `getMarketPrices`, `getPriceTrends`, `getWeather`, `getAdvisories`, and `askAssistant` (Edge Function `fetch` only; no direct DB queries).
- Created reusable `src/components/DataStatusState.tsx` (`DataStatusBadge`, `DataStatusBanner`, `DataStatePanel`) supporting all six states: `live`, `stale`, `demo` (`DEMO DATA — NOT LIVE`), `unavailable`, `loading`, and `error`, with matching `oklch` CSS rules in `src/styles.css`.
- Preserved all five existing screens (`home`, `market`, `weather`, `assistant`, `advisory`), navigation, crop selection, and Telugu-first design in `src/routes/index.tsx`, adopting `DataStatusBadge` and `DataStatusBanner` while remaining honestly in `demo` / `unavailable` state.
- Added unit tests in `src/test/api-service.test.ts` and `src/test/data-status-ui.test.tsx`.

**Changed / added files:**
- `.env.example` (added)
- `src/types/api.ts` (added)
- `src/services/api.ts` (added)
- `src/components/DataStatusState.tsx` (added)
- `src/styles.css` (edited — added status state CSS variants)
- `src/routes/index.tsx` (edited — adopted `DataStatusBadge` / `DataStatusBanner`)
- `src/test/api-service.test.ts` (added)
- `src/test/data-status-ui.test.tsx` (added)
- `HANDOFF.md` (updated)

**Verification results:**
- `npm install`: succeeded (522 packages added; `node_modules` was previously absent).
- `npm test` (Vitest v4.1.12): 4/4 test files passed, 14/14 tests passed. (Note: sandbox emitted an `EPERM` warning when Vitest probed `C:\Users\doddi\Downloads\package.json` outside the workspace, causing shell exit 1 despite all tests passing.)
- `npx eslint` on all new Stage 1 files (`src/types/api.ts`, `src/services/api.ts`, `src/components/DataStatusState.tsx`, `src/test/api-service.test.ts`, `src/test/data-status-ui.test.tsx`): **0 errors, 0 warnings** (`EXIT=0`).
- `npm run lint` (repo-wide): fails due to pre-existing CRLF (`Delete ␍`) Prettier formatting across unmodified Lovable template files.
- `npx tsc --noEmit`: **passed** (`EXIT=0`).
- `npm run build` (Vite + SSR + Nitro cloudflare-module): **passed** (`EXIT=0`).

**Remaining tasks (Next stages):**
- Create free-tier Supabase project and finalize SQL migration from `DATABASE_SCHEMA.md` (Stage 2).
- Implement all five approved Supabase Edge Functions (`market-prices`, `price-trends`, `weather`, `advisories`, `assistant`) and wire frontend TanStack Query hooks (Stage 3).
- Live-test and integrate `AGMARKNET`/`data.gov.in` market data (Stage 4) and `IMD`/`IMD Agromet` weather & advisories (Stage 5).
- Implement grounded Telugu assistant with evidence/limitations (Stage 6) and optional Telugu Web Speech API voice progressive enhancement (Stage 7).
- Expand E2E/mobile tests and deploy (Stage 8).

### Stage 2A — Database Migration Preparation (Committed — `1581739`)

**Status:** Committed on `antigravity-development` (`1581739`). Per user report, the initial schema migration has been applied to Supabase (not independently verified from this workspace).

**Migration file:**
- `supabase/migrations/20261226121226_init_rythu_mithrudu_schema.sql`

**Tables created (exact match to `DATABASE_SCHEMA.md`):**
1. `public.data_sources` (PK `id uuid`, unique `code`, `data_domain` check `in ('market', 'weather', 'advisory')`)
2. `public.market_price_observations` (PK `id uuid`, FK `source_id -> public.data_sources(id)`, `crop` check `in ('paddy', 'chilli', 'tomato')`, `currency = 'INR'` check, `market_price_nonnegative` check)
3. `public.weather_records` (PK `id uuid`, FK `source_id -> public.data_sources(id)`, `record_type` check `in ('observation', 'forecast', 'warning')`, `weather_validity_order` check)
4. `public.advisory_records` (PK `id uuid`, FK `source_id -> public.data_sources(id)`, `crop` check `in ('paddy', 'chilli', 'tomato')`, `language` check `in ('te', 'en')`, `advisory_validity_order` check)

**Indexes & constraints:**
- Extension: `pgcrypto` (for `gen_random_uuid()`)
- Performance indexes (5): `idx_market_crop_district_date`, `idx_market_fetched_at`, `idx_weather_district_issued`, `idx_weather_type_validity`, `idx_advisory_crop_district_issued`
- Partial unique indexes (3): `uq_market_source_record`, `uq_weather_source_record`, `uq_advisory_source_record_language`
- Data handling: **zero** seed inserts / zero fabricated records.

**RLS configuration:**
- Row Level Security enabled on all 4 tables.
- **Zero** `CREATE POLICY` statements (no anonymous `INSERT`/`UPDATE`/`DELETE`, no public `SELECT`).
- Browser must never query tables directly; Edge Functions will access tables using server-side credentials.

**Validation performed:**
- Supabase CLI availability: **Not installed locally** (local CLI dry-run/lint could not be executed).
- Static structural check (Node.js): balanced parentheses (`47`/`47`), exact 4 tables, exact 8 indexes, exact 3 FKs to `public.data_sources(id)`, exact canonical crop check constraints (`'paddy', 'chilli', 'tomato'`), RLS enabled on all 4 tables, 0 policies, 0 inserts.

**Outstanding issues:**
- Remote schema verification (tables, indexes, RLS, zero anonymous policies) has not been independently re-verified from this workspace.

**Next step:**
- Proceed with remaining Stage 3 Edge Functions while keeping remote schema verification tracked before deployment.

### Stage 3A & Stage 3B — Shared Edge Function Foundation & `GET /market-prices` (Committed — `35e3da1`, Pending Deploy)

**Status:** Committed on `antigravity-development` (`35e3da1`), NOT deployed yet. Note: Stage 3A (`supabase/functions/_shared/`) had not been written to disk yet when Stage 3B was requested, so both Stage 3A and Stage 3B were implemented together cleanly.

**Stage 3A files added (`supabase/functions/_shared/`):**
- `types.ts` — Deno 2 shared contract types & canonical constants (`ALLOWED_CROPS`, `ALLOWED_LANGUAGES`, `ALLOWED_WEATHER_TYPES`, `SUPPORTED_DISTRICT`, `SUPPORTED_STATE`, `MAX_QUESTION_LENGTH`).
- `env.ts` — Secure `Deno.env.get(...)` helpers (`getOptionalEnv`, `getRequiredEnv`, `getAllowedOrigins`, `getSupabaseServerConfig`).
- `cors.ts` — Origin-allowlisted CORS helper (`buildCorsHeaders`, `handleCorsPreflight`, `isOriginAllowed`); no wildcard `*`.
- `response.ts` — Standard JSON and sanitized error builders (`jsonResponse`, `errorResponse`, `errorFromException`).
- `validation.ts` — Pure parameter/body validators (`ValidationError`, `parseCropParam`, `parseDistrictParam`, `parseLanguageParam`, `parseLimitParam`, `parseDaysParam`, `parseBooleanParam`, `parseWeatherTypesParam`, `parseAssistantBody`).
- `supabase.ts` — Server-side `createServiceRoleClient()` using `npm:@supabase/supabase-js@2` (stateless, server-only).

**Stage 3B files added (`supabase/functions/market-prices/`):**
- `handler.ts` — Pure, unit-testable `handleMarketPricesRequest()` querying `MarketPriceRepository`, mapping exact `DATABASE_SCHEMA.md` columns to exact `API_CONTRACT.md` response fields, deduplicating `sources`, classifying `live` / `stale` / `demo` / `unavailable`, and sanitizing errors.
- `index.ts` — Thin Deno 2 entrypoint (`Deno.serve`) querying `market_price_observations` joined with `data_sources!inner` via `createServiceRoleClient()`.

**Tests added:**
- `src/test/edge-shared.test.ts` (11 tests)
- `src/test/market-prices-function.test.ts` (13 tests after Stage 3C hardening pass)

**Data freshness decision:**
- Per `ARCHITECTURE.md` §8, **no hardcoded freshness threshold was invented**. `staleAfterMs` (`MARKET_PRICE_STALE_AFTER_MS`) is optional and unset by default.
- When `MARKET_PRICE_STALE_AFTER_MS` is **unset or invalid**, non-demo rows conservatively return **`dataStatus: "stale"`** (never `"live"`) with actual `observedOn` and `fetchedAt` timestamps; demo-only or mixed demo/real rows return `demo`; empty results return `unavailable`.

**Verification results (as of Stage 3C hardening):**
- `npm test` (Vitest v4.1.12): **7/7 test files passed, 55/55 tests passed**.
- `npx eslint` on changed Stage 3C TypeScript files: **0 errors, 0 warnings**.
- `npx tsc --noEmit`: **passed**.

**Remaining / next steps:**
- Run `deno check` / `supabase functions serve` in an environment with Deno/Supabase CLI before deploying `market-prices` and `price-trends`.
- Obtain approval on freshness threshold (`MARKET_PRICE_STALE_AFTER_MS`) after testing real market-price provider cadence (note: `observed_on` is compared from UTC midnight).
- Next endpoints (when approved): `weather`, `advisories`, `assistant`.

### Stage 3C — `GET /price-trends` & Shared Market Helpers (Implemented & Hardened — Pending Commit / Review / Deploy)

**Status:** Implemented and hardened locally on `antigravity-development` (NOT committed, NOT pushed, NOT deployed).

**Files created / modified:**
- `supabase/functions/_shared/market-helpers.ts` (created) — shared helpers reused by `market-prices` and `price-trends`: `MAX_CLOCK_SKEW_MS` (5 min), `parseStaleAfterMs`, `toNullableNumber`, strict `parseIsoTimestampMs` (requires ISO 8601 datetime with `Z` or `±HH:MM` and valid calendar/time values), `parseDateOnlyMs` (rejects impossible dates like `2026-02-30`), `formatUtcDate`, `calculateUtcDateRange`, `unwrapDataSource`, `requireDataSource`, `addUniqueSource`, canonical UTC `resolveNewestFetchedAt`, and `classifyMarketFreshness` (invalid `nowMs` and future timestamps beyond clock skew fail conservatively to `stale`).
- `supabase/functions/_shared/types.ts` (updated) — added `DEFAULT_TREND_DAYS = 7`, `PriceTrendPeriod`, `PriceTrendPoint`, and `PriceTrendResponse`.
- `supabase/functions/market-prices/handler.ts` (refactored) — reuses `_shared/market-helpers.ts` while re-exporting `parseStaleAfterMs` and `JoinedDataSourceRow`.
- `supabase/functions/price-trends/handler.ts` (created) — pure `handlePriceTrendsRequest()` implementing `API_CONTRACT.md` §4 with inclusive 7-day UTC range, sparse-date honesty, `null` vs `0` preservation, `sourceId` mapped to `data_sources.code`, source deduplication, `MAX_PRICE_TREND_ROWS = 1000` truncation detection via `totalCount` disclosed in `message`, CORS/method guards, and sanitized errors.
- `supabase/functions/price-trends/index.ts` (created) — thin Deno 2 entrypoint using `createServiceRoleClient()`, `data_sources!inner`, `{ count: "exact" }`, `.limit(MAX_PRICE_TREND_ROWS)`, and ordering `observed_on ASC, fetched_at DESC`.
- `src/test/price-trends-function.test.ts` (created, 17 tests) and `src/test/market-prices-function.test.ts` (updated, 13 tests).

**Runtime validation status:**
- **Deno runtime validation (`deno check` / `deno test`) and `supabase functions serve` have NOT yet been performed** (neither Deno nor Supabase CLI is installed in this workspace).
- `tsc --noEmit` checks `_shared/*.ts` and `handler.ts` transitively via Vitest imports, but does not directly check `supabase/functions/**/index.ts`.
