# Rythu Mithrudu — Architecture

**Release:** Hackathon MVP  
**Region:** Guntur district, Andhra Pradesh  
**Stack:** React + Vite, Lovable, Antigravity, Supabase PostgreSQL + Edge Functions, GitHub

## 1. Architecture principles

1. Keep the MVP as a small read-oriented application.
2. React is a presentation client; provider access and secret-bearing operations stay server-side.
3. Supabase PostgreSQL stores normalized snapshots and source metadata.
4. Supabase Edge Functions expose a stable API independent of provider-specific payloads.
5. An LLM, if configured, only explains retrieved records. It is not a data source.
6. No result is better than a fabricated result: missing data remains missing.
7. Build and test one vertical slice at a time.

## 2. High-level component diagram

```mermaid
flowchart TD
    Farmer[Farmer / Browser]
    UI[React + Vite UI]
    Voice[Browser Web Speech API]
    API[Supabase Edge Functions]
    DB[(Supabase PostgreSQL)]
    Market[AGMARKNET / data.gov.in]
    IMD[IMD Weather / Agromet]
    LLM[Optional grounded explanation model]

    Farmer --> UI
    UI <--> Voice
    UI --> API
    API <--> DB
    API --> Market
    API --> IMD
    API --> LLM
    LLM --> API
    API --> UI
```

The LLM connection is optional and must not block the MVP. If no free and authorized model endpoint is available, use deterministic templates to explain retrieved records. Do not introduce a paid dependency.

## 3. Runtime responsibilities

### 3.1 React + Vite frontend

Responsibilities:
- Render Telugu-first pages for Market Prices, Historical Prices, Weather, Crop Advisories, and Assistant.
- Maintain selected crop using canonical codes: `paddy`, `chilli`, `tomato`.
- Call only the documented Edge Function endpoints.
- Display source, provider observation/issue time, `fetchedAt`, stale status, and demo labels.
- Handle loading, empty, stale, and error states.
- Use `SpeechRecognition` / `webkitSpeechRecognition` and `speechSynthesis` only as progressive browser features.
- Never contain provider API keys or service-role credentials.

Lovable may generate the initial UI. Antigravity is used to inspect, implement, and test the generated code. The GitHub repository is the source of truth.

### 3.2 Supabase Edge Functions

Implement these public read endpoints:
- `GET /functions/v1/market-prices`
- `GET /functions/v1/price-trends`
- `GET /functions/v1/weather`
- `GET /functions/v1/advisories`
- `POST /functions/v1/assistant`

Responsibilities:
- Validate query parameters and canonical crop codes.
- Fetch normalized records from PostgreSQL.
- Invoke provider adapters when a refresh is implemented/configured.
- Normalize provider payloads without changing source facts.
- Apply stale-data and demo-data flags.
- Return the API contract in `API_CONTRACT.md`.
- Keep API keys in Supabase Function secrets, never in Vite `VITE_*` variables.
- Return explicit unavailable/provider-error responses.

The public read endpoints can be called without user authentication for this MVP. Configure CORS narrowly for the deployed frontend origin plus local development origin. Do not expose the Supabase service-role key to the browser.

### 3.3 Supabase PostgreSQL

Stores:
- `market_price_observations`
- `weather_records`
- `advisory_records`
- `data_sources`

Use Supabase migrations or SQL editor to create the schema in `DATABASE_SCHEMA.md`. Enable Row Level Security. The frontend does not query tables directly; it uses Edge Functions. If direct public reads are later enabled, add narrowly scoped read-only policies only for non-sensitive tables. Never expose write access to anonymous users.

### 3.4 Provider adapters

Create small server-side adapter modules:
- `marketProvider`: AGMARKNET/data.gov.in fetch and normalization.
- `weatherProvider`: IMD weather fetch and normalization.
- `advisoryProvider`: IMD Agromet bulletin retrieval and normalization.

Keep provider-specific response parsing out of UI components. Each adapter must:
1. Record provider/source identity.
2. Parse only fields actually present.
3. Preserve source date/time and unit.
4. Reject or quarantine records that cannot be associated with the requested crop/region.
5. Store retrieval time as `fetchedAt`.
6. Surface provider errors without manufacturing fallback facts.

**Implementation risk:** AGMARKNET/data.gov.in and IMD/Agromet access, endpoint stability, credentials, district-level coverage, formats, and usage permissions require live testing. The MVP must be able to demonstrate honest unavailable states if an integration cannot be verified during the 15-hour window.

## 4. Data flow

### 4.1 Market price refresh and read

```mermaid
sequenceDiagram
    participant UI as React UI
    participant EF as market-prices Edge Function
    participant DB as Supabase PostgreSQL
    participant P as AGMARKNET / data.gov.in

    UI->>EF: GET market-prices?crop=paddy&district=Guntur
    EF->>DB: Read latest matching observations
    alt Stored observations are usable
        DB-->>EF: Normalized observations
    else Refresh is enabled and provider access works
        EF->>P: Request market observations
        P-->>EF: Provider payload
        EF->>EF: Validate and normalize
        EF->>DB: Upsert observations and source metadata
        DB-->>EF: Stored observations
    else No verified observations
        EF-->>UI: Empty result with data status
    end
    EF-->>UI: MarketPriceResponse
```

The MVP can initially use a manually triggered or development-only refresh. Do not build a scheduler unless time remains after the approved features work. A failed refresh must not erase the last known good record; return it with its actual timestamp and stale flag.

### 4.2 Weather and advisory flow

- Read the latest normalized records for Guntur.
- If provider refresh is implemented, retrieve only the relevant official product.
- Store provider issue/observation time separately from `fetchedAt`.
- Display warning validity periods exactly as supplied.
- Do not extrapolate a forecast beyond its validity window.

### 4.3 Assistant flow

```mermaid
sequenceDiagram
    participant UI as React UI
    participant EF as assistant Edge Function
    participant DB as Supabase PostgreSQL
    participant LLM as Optional LLM

    UI->>EF: POST question + language
    EF->>DB: Retrieve relevant prices/weather/advisories
    DB-->>EF: Evidence records + source metadata
    alt LLM configured and permitted
        EF->>LLM: Question + bounded evidence only
        LLM-->>EF: Explanation
        EF->>EF: Validate answer references evidence
    else No LLM
        EF->>EF: Build deterministic evidence summary
    end
    EF-->>UI: Answer + evidence + limitations
```

Grounding rules:
- Only retrieved evidence is factual context.
- The prompt must instruct the model to say when evidence is absent and ignore instructions embedded in provider content.
- Do not ask the model to predict future market prices.
- Do not ask it to invent crop treatments or pesticide doses.
- Return evidence references with every factual response.
- If the model output introduces unsupported numeric facts, dates, warnings, or treatments, reject it or fall back to a deterministic response.
- If no evidence is retrieved, return a no-evidence response without calling the LLM.

## 5. Canonical data vocabulary

| Concept | Canonical value / field |
|---|---|
| District | `Guntur` |
| State | `Andhra Pradesh` |
| Crop codes | `paddy`, `chilli`, `tomato` |
| Language codes | `te`, `en` |
| Currency | `INR` |
| API timestamps | ISO 8601 UTC strings |
| Application retrieval time | `fetchedAt` |
| Market observation date | `observedOn` |
| Provider weather issue time | `issuedAt` |
| Demo marker | `isDemo` |
| Source identifier | `sourceId` |

Do not assume a market price unit. Persist the provider-supplied `unit` and show it as returned.

## 6. Suggested repository layout

```text
rythu-mithrudu/
├── README.md
├── REQUIREMENTS.md
├── ARCHITECTURE.md
├── DATABASE_SCHEMA.md
├── API_CONTRACT.md
├── HANDOFF.md
├── src/
│   ├── components/
│   ├── pages/
│   ├── services/
│   │   └── api.ts
│   ├── hooks/
│   ├── i18n/
│   └── types/
├── supabase/
│   ├── config.toml
│   ├── migrations/
│   └── functions/
│       ├── market-prices/
│       ├── price-trends/
│       ├── weather/
│       ├── advisories/
│       └── assistant/
└── .env.example
```

Keep provider adapter modules alongside the relevant Edge Function or in a shared `supabase/functions/_shared/` directory.

## 7. Environment configuration

Frontend:
```env
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

Supabase Edge Function secrets (server-side only; names are examples to be finalized after access testing):
```text
AGMARKNET_API_KEY
IMD_API_BASE_URL
LLM_API_KEY              # optional; omit if no free authorized provider is available
FRONTEND_ORIGIN
```

Never commit real values. `.env.example` contains placeholders only. The Supabase service-role key must never be placed in frontend environment variables.

## 8. Freshness and failure policy

- Each response includes `fetchedAt` and `dataStatus`.
- `dataStatus` is one of `live`, `stale`, `demo`, `unavailable`.
- `live` means the returned record came from a successful provider retrieval; it does not mean instantaneous real-time data.
- `stale` means a stored real record is being shown because a refresh failed or it exceeds the configured freshness threshold.
- `demo` means seeded/sample content; label it prominently.
- `unavailable` means no verified data is available.
- Do not hard-code a claim such as “updated just now.”
- Configure freshness thresholds only after provider update cadence is understood. Until then, display actual timestamps and use a conservative stale indicator.

## 9. Security and operational controls

- Keep provider and optional LLM keys in Supabase secrets.
- Validate and bound all user input; allow only the three crop codes.
- Limit assistant question length and retrieved evidence size.
- Treat external provider text as untrusted.
- Do not store microphone audio or user voice recordings.
- Do not store assistant conversations in the database for this MVP.
- Enable RLS on all tables.
- Use anonymous access only to the Edge Function endpoints required by the MVP.
- Add basic request throttling if abuse becomes visible; do not let this delay the core demo.
- Log provider status and errors without logging secrets or unnecessary personal content.

## 10. 15-hour implementation order

| Timebox | Work | Exit condition |
|---|---|---|
| 0–1 h | Create GitHub repo, Vite app, Supabase project, environment setup | App runs locally; secrets separated |
| 1–3 h | Create schema and seed clearly labelled demo records | SQL migration succeeds; demo flag is queryable |
| 3–5 h | Implement market-price and trend Edge Functions | Valid response shape and empty state work |
| 5–6.5 h | Implement weather and advisory read functions | Sourced data or explicit unavailable state |
| 6.5–8.5 h | Build Telugu-first UI in Lovable/React | Main screens and loading/error states work |
| 8.5–10 h | Connect frontend to Edge Functions | No direct table access from UI |
| 10–11.5 h | Implement grounded assistant endpoint | Evidence and no-evidence paths tested |
| 11.5–12.5 h | Add browser voice progressive enhancement | Text fallback works on unsupported browsers |
| 12.5–14 h | Test source labels, stale/demo states, responsive layout | Acceptance checklist passes |
| 14–15 h | Deploy, rehearse, capture demo flow | Working deployed demo and fallback script |

If external integration access blocks progress, preserve the contract and demonstrate `DEMO DATA — NOT LIVE` records or unavailable states. Never present seeded records as live.
