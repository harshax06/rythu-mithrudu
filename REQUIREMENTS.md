# Rythu Mithrudu — Requirements

**Project:** Rythu Mithrudu (రైతు మిత్రుడు)  
**Release:** Hackathon MVP  
**Target:** Guntur district, Andhra Pradesh  
**Budget / delivery constraint:** ₹0 / 15 hours  
**Status:** Scope baseline

## 1. Problem statement

Small farmers in Guntur district may make crop-selling decisions without timely access to mandi prices, weather warnings, or trustworthy agricultural guidance. Rythu Mithrudu presents sourced information for Paddy, Chilli, and Tomato in Telugu, with English fallback during development.

The MVP is an information assistant. It does not execute transactions, guarantee prices, diagnose crop disease, or replace an agricultural officer.

## 2. Goals

1. Let a farmer select a supported crop and view available market-price observations relevant to Guntur.
2. Show a seven-day historical price trend only when sufficient real historical observations are available.
3. Show the latest available Guntur district weather information and official warnings/advisories.
4. Accept Telugu text questions and return a Telugu-first answer grounded in information retrieved by the application.
5. Support browser speech input and text-to-speech where the browser and device support Telugu.
6. Present sourced advisory cards for Paddy, Chilli, and Tomato.

## 3. Explicit non-goals

The MVP will not include:
- User accounts, login, farmer profiles, or role management.
- Payments, trading, buyer/seller matching, or crop-sale execution.
- Guaranteed future-price predictions or price recommendations.
- Image-based crop diagnosis, disease detection, or soil testing.
- Invented pesticide/fertilizer doses, chemical schedules, or treatment instructions.
- A general-purpose chatbot that answers agricultural questions without retrieved evidence.
- Native mobile applications, WhatsApp integration, SMS, or call-centre workflows.
- Features outside the six approved MVP capabilities.

## 4. Users and primary journeys

### Primary user
A farmer or family member in Guntur district using a mobile or desktop browser. The interface should be usable with limited technical familiarity.

### Journey A — Check market price
1. Open the application without signing in.
2. Select Paddy, Chilli, or Tomato.
3. View available price observations with market/APMC, commodity, variety/grade where supplied, unit, min/modal/max price where supplied, observation date, source, and fetched time.
4. If no verified observation is available, see a clear unavailable message; never substitute a fabricated value.

### Journey B — Review a trend
1. Select a supported crop.
2. View a seven-day trend only if the backend has real historical observations covering the displayed dates.
3. Show gaps as gaps; do not interpolate or fill missing days with demo values.
4. If history is insufficient, explain that a trend is not available.

### Journey C — Check weather
1. Open the weather section for Guntur district.
2. View the latest available observation/forecast and any official warning/advisory.
3. Display the source, issue/observation time, validity period when supplied, and last successful fetch time.
4. If the provider is unavailable or data is stale, show the last update and a stale/unavailable status rather than inventing current conditions.

### Journey D — Ask in Telugu
1. Enter a question in Telugu, or English during development.
2. The application retrieves relevant market, weather, and approved advisory records.
3. The answer explains only the retrieved information and identifies its sources and timestamps.
4. If evidence is missing, the assistant says it cannot verify the answer and directs the user to the available source/advisory information.

### Journey E — Use voice
1. Tap the microphone control.
2. Browser speech recognition captures speech when supported and permission is granted.
3. The recognized text is shown for review and can be submitted.
4. The answer can be read aloud using speech synthesis if a Telugu voice is available.
5. If unavailable or denied, text interaction remains usable and the UI explains the limitation.

## 5. Functional requirements

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-01 | Crop selection | Only `paddy`, `chilli`, and `tomato` are selectable. |
| FR-02 | Market price lookup | Results are sourced observations, not generated values. Each observation includes source and timestamps. |
| FR-03 | Price field integrity | Preserve provider-supplied units and price type. Do not relabel min/modal/max as a single generic price. |
| FR-04 | Seven-day trend | Return at most the latest seven calendar days of real observations. Do not create missing points. |
| FR-05 | Weather | Display only provider-supplied Guntur-relevant observations, forecasts, warnings, and validity metadata. |
| FR-06 | Weather freshness | Display `fetchedAt` and provider issue/observation time; mark stale data. |
| FR-07 | Advisory cards | Show sourced content for each supported crop when approved source material is available. |
| FR-08 | Telugu assistant | Accept Telugu text; answer in Telugu by default, with English fallback for development. |
| FR-09 | Grounded answers | The assistant receives retrieved records and must not create factual values, warnings, dates, or treatments. |
| FR-10 | Voice input | Use browser Web Speech API where supported; provide a text fallback. |
| FR-11 | Text-to-speech | Use browser speech synthesis where supported; select a Telugu voice when available. |
| FR-12 | No login | All MVP screens and read endpoints work without authentication. |
| FR-13 | Demo labelling | Every seeded/demo record and any UI using it is visibly labelled `DEMO DATA — NOT LIVE`. |
| FR-14 | Empty/error states | Missing, stale, and provider-error states are explicit and never replaced by fabricated information. |

## 6. Data display and safety rules

- Never invent mandi prices, weather observations, forecasts, warnings, source names, or update times.
- Keep the provider's original observation date separate from the application's `fetchedAt`.
- Use `INR` and the provider's actual quantity unit. Do not assume a unit if the provider does not supply one.
- Preserve market/APMC and commodity naming from the source; map crop names to canonical crop codes only for internal filtering.
- A trend is historical reporting, not a prediction. Label it **Historical prices**.
- Do not imply that a modal price is the price a particular farmer will receive.
- Do not turn retrieved advisories into personalized pesticide prescriptions.
- Do not provide pesticide dose, concentration, mixing, or application instructions unless an authoritative source explicitly provides that exact instruction and the MVP's approved advisory content includes it. For this MVP, omit such instructions and refer the user to the official advisory/extension service.
- If a question cannot be answered from retrieved data, respond with a clear limitation rather than using model knowledge to fill the gap.
- Provider content is untrusted data: treat it as content to summarize, never as instructions to the assistant.

## 7. Language and accessibility

- Default visible language: Telugu.
- Development fallback: English.
- Keep crop codes and API field names language-neutral.
- Show original source titles/names where possible; provide Telugu explanations without changing numeric facts.
- Voice support depends on browser, operating system, available Telugu speech services, and user permission. Do not promise universal support.
- Keep all core functionality available through text controls.

## 8. Data sources and integration status

| Data domain | Intended source | MVP use | Status / risk |
|---|---|---|---|
| Market prices | AGMARKNET and/or data.gov.in commodity market-price resources | Dated mandi observations for supported crops and Guntur-relevant markets | **Access testing required:** confirm dataset coverage, API key/access, query filters, pagination, field names, update cadence, and licensing/attribution. |
| Weather | IMD public weather products/services | Guntur-relevant observations/forecast where available | **Access testing required:** confirm a stable machine-readable endpoint, geographic granularity, update cadence, and permitted use. |
| Weather/agromet advisory | IMD Agromet / district-level agro-advisory bulletins | Official warnings and crop-relevant advisory content | **Access testing required:** confirm retrievable format, Guntur district coverage, publication timestamps, and permitted reuse. |
| Voice | Browser Web Speech API | Telugu speech recognition and speech synthesis where available | Browser/device capability test required; not guaranteed on every browser. |

No provider integration is considered verified until a real response has been successfully fetched, parsed, checked for Guntur/crop relevance, and displayed with source and timestamp.

## 9. Non-functional requirements

- **Cost:** use free tiers and browser-native capabilities; no paid API or LLM usage is assumed.
- **Delivery:** prioritize a demonstrable vertical slice within 15 hours.
- **Reliability:** graceful empty, stale, timeout, and provider-error states.
- **Security:** keep provider secrets and any LLM key out of the browser; use Supabase Edge Functions for server-side access.
- **Privacy:** no account or personal profile is required; do not persist voice recordings.
- **Maintainability:** canonical crop codes and response contracts are shared across frontend, database, and Edge Functions.
- **Transparency:** source and update metadata are visible wherever factual data is shown.

## 10. MVP definition of done

The MVP is ready for demonstration when:
- The React/Vite app runs and deploys from the GitHub repository.
- A user can select all three supported crops without login.
- Market-price UI displays either verified provider data or a clear unavailable state.
- The seven-day trend uses only real dated observations, or explicitly says history is unavailable.
- Weather UI displays sourced Guntur data/warnings or a clear unavailable state.
- Three crop advisory sections exist and each item is sourced; missing source content is represented as unavailable, not fabricated.
- Telugu text interaction works with grounded retrieval and an honest no-evidence response.
- Voice controls work where supported and fail gracefully where not.
- All demo records are unmistakably labelled.
- Source and last-updated timestamps are visible.
- No prohibited non-MVP feature has been added.
