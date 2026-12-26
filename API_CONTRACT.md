# Rythu Mithrudu — API Contract

**Base URL:** `https://<project-ref>.supabase.co/functions/v1`  
**Transport:** HTTPS  
**Format:** JSON  
**Authentication:** No farmer login. Public MVP endpoints use the Supabase anon context; server-side provider credentials remain in Edge Function secrets.  
**Region defaults:** `state=Andhra Pradesh`, `district=Guntur`

## 1. Contract conventions

- All timestamps are ISO 8601 UTC strings.
- All crop parameters use `paddy`, `chilli`, or `tomato`.
- All responses include `dataStatus`, `fetchedAt`, and `sources` where applicable.
- `dataStatus` values: `live`, `stale`, `demo`, `unavailable`.
- `live` means provider-fetched data, not a guarantee of instantaneous real-time updates.
- `stale` means a previously retrieved real record is being shown after a refresh failure or freshness threshold.
- `demo` means sample/seed data and must be visibly labelled `DEMO DATA — NOT LIVE`.
- `unavailable` means no verified record can be returned.
- Missing provider fields remain `null`; do not synthesize them.
- Do not infer price units, observation dates, weather validity, or advisory publication times.
- Error responses use a stable `error` object.

## 2. Shared types

```ts
export type CropCode = "paddy" | "chilli" | "tomato";
export type LanguageCode = "te" | "en";
export type DataStatus = "live" | "stale" | "demo" | "unavailable";

export interface SourceInfo {
  sourceId: string;
  name: string;
  url: string | null;
  attribution: string | null;
}

export interface ApiError {
  code: string;
  message: string;
  retryable: boolean;
}
```

## 3. GET `/market-prices`

Returns the latest available market observations for one supported crop in Guntur district.

### Query parameters

| Parameter | Required | Default | Rules |
|---|---:|---|---|
| `crop` | Yes | — | `paddy`, `chilli`, or `tomato` |
| `district` | No | `Guntur` | MVP supports `Guntur` only |
| `limit` | No | `30` | Integer 1–100 |
| `includeDemo` | No | `false` | `true` only for development/demo testing |

### Example request

```http
GET /functions/v1/market-prices?crop=chilli&district=Guntur&limit=30
```

### Success response

```json
{
  "dataStatus": "live",
  "district": "Guntur",
  "state": "Andhra Pradesh",
  "crop": "chilli",
  "fetchedAt": "2026-12-26T04:30:00Z",
  "observations": [
    {
      "id": "a-normalized-record-id",
      "market": "Provider-supplied market name",
      "commodity": "Provider-supplied commodity",
      "variety": null,
      "grade": null,
      "observedOn": "2026-12-25",
      "minPrice": null,
      "modalPrice": null,
      "maxPrice": null,
      "currency": "INR",
      "unit": "Provider-supplied unit",
      "sourceId": "agmarknet",
      "sourceName": "AGMARKNET",
      "sourceUrl": null,
      "fetchedAt": "2026-12-26T04:30:00Z",
      "isDemo": false
    }
  ],
  "sources": [
    {
      "sourceId": "agmarknet",
      "name": "AGMARKNET",
      "url": null,
      "attribution": null
    }
  ],
  "message": null
}
```

The example values are schema illustrations, not actual Guntur market data. Implementations must return actual provider values or `null`/empty results.

### Empty response

```json
{
  "dataStatus": "unavailable",
  "district": "Guntur",
  "state": "Andhra Pradesh",
  "crop": "tomato",
  "fetchedAt": "2026-12-26T04:30:00Z",
  "observations": [],
  "sources": [],
  "message": "No verified market-price observations are currently available."
}
```

## 4. GET `/price-trends`

Returns actual historical observations in a seven-calendar-day window. This is not a forecast.

### Query parameters

| Parameter | Required | Default | Rules |
|---|---:|---|---|
| `crop` | Yes | — | Supported `CropCode` |
| `district` | No | `Guntur` | `Guntur` only |
| `days` | No | `7` | MVP accepts exactly `7` |
| `includeDemo` | No | `false` | Development/demo only |

### Example request

```http
GET /functions/v1/price-trends?crop=paddy&district=Guntur&days=7
```

### Success response

```json
{
  "dataStatus": "live",
  "district": "Guntur",
  "state": "Andhra Pradesh",
  "crop": "paddy",
  "period": {
    "from": "2026-12-20",
    "to": "2026-12-26",
    "label": "Historical prices — last 7 calendar days"
  },
  "fetchedAt": "2026-12-26T04:30:00Z",
  "points": [
    {
      "observedOn": "2026-12-25",
      "market": "Provider-supplied market name",
      "modalPrice": null,
      "currency": "INR",
      "unit": "Provider-supplied unit",
      "sourceId": "agmarknet",
      "isDemo": false
    }
  ],
  "sources": [],
  "message": "Only dates with verified observations are included. Missing dates are not estimated."
}
```

The response may contain fewer than seven points or no points. Never interpolate missing dates. If no usable history exists, return `dataStatus: "unavailable"` and `points: []`.

## 5. GET `/weather`

Returns the latest available Guntur district weather observations, forecasts, and warnings.

### Query parameters

| Parameter | Required | Default | Rules |
|---|---:|---|---|
| `district` | No | `Guntur` | `Guntur` only |
| `types` | No | `observation,forecast,warning` | Comma-separated allowed record types |

### Example request

```http
GET /functions/v1/weather?district=Guntur&types=observation,forecast,warning
```

### Success response

```json
{
  "dataStatus": "live",
  "district": "Guntur",
  "state": "Andhra Pradesh",
  "fetchedAt": "2026-12-26T04:30:00Z",
  "records": [
    {
      "id": "normalized-weather-record-id",
      "recordType": "warning",
      "locationName": null,
      "issuedAt": null,
      "observedAt": null,
      "validFrom": null,
      "validTo": null,
      "summary": "Provider-supplied warning summary",
      "details": {},
      "sourceId": "imd_weather",
      "sourceName": "India Meteorological Department",
      "sourceUrl": null,
      "fetchedAt": "2026-12-26T04:30:00Z",
      "isDemo": false
    }
  ],
  "sources": [],
  "message": null
}
```

The response is illustrative. Do not manufacture warning text, weather values, or validity periods. If the provider does not return a district-level product, do not imply that a nearby station represents all of Guntur district; identify the actual location/granularity.

## 6. GET `/advisories`

Returns source-backed advisory cards for one supported crop.

### Query parameters

| Parameter | Required | Default | Rules |
|---|---:|---|---|
| `crop` | Yes | — | Supported `CropCode` |
| `district` | No | `Guntur` | `Guntur` only |
| `language` | No | `te` | `te` or `en` |
| `includeExpired` | No | `false` | Development/debug only |

### Example request

```http
GET /functions/v1/advisories?crop=tomato&district=Guntur&language=te
```

### Success response

```json
{
  "dataStatus": "live",
  "district": "Guntur",
  "state": "Andhra Pradesh",
  "crop": "tomato",
  "language": "te",
  "fetchedAt": "2026-12-26T04:30:00Z",
  "advisories": [
    {
      "id": "normalized-advisory-id",
      "title": "Source-derived advisory title",
      "content": "Faithful source-derived content or reviewed translation.",
      "issuedAt": null,
      "validFrom": null,
      "validTo": null,
      "sourceId": "imd_agromet",
      "sourceName": "IMD Agromet",
      "sourceUrl": null,
      "fetchedAt": "2026-12-26T04:30:00Z",
      "isDemo": false
    }
  ],
  "sources": [],
  "message": null
}
```

Do not create crop-specific recommendations from general model knowledge. Do not add pesticide doses or treatment instructions not explicitly present in approved authoritative source material. If no advisory is found for a crop, return an empty array and an unavailable message.

## 7. POST `/assistant`

Returns a Telugu-first explanation grounded in retrieved records.

### Request

```json
{
  "question": "గుంటూరులో మిర్చి మార్కెట్ ధరలు ఏమిటి?",
  "language": "te",
  "crop": "chilli"
}
```

Fields:
- `question`: required string, trimmed, maximum 1000 characters.
- `language`: optional `te` or `en`; defaults to `te`.
- `crop`: optional supported crop code. If omitted, retrieval may use the question and all approved MVP datasets; do not guess a crop when ambiguous.

### Success response

```json
{
  "answer": "ప్రస్తుతం ధృవీకరించిన సమాచారం ఆధారంగా ...",
  "language": "te",
  "dataStatus": "live",
  "fetchedAt": "2026-12-26T04:30:00Z",
  "evidence": [
    {
      "recordType": "market_price",
      "recordId": "normalized-record-id",
      "summary": "Source-backed evidence summary",
      "sourceId": "agmarknet",
      "sourceName": "AGMARKNET",
      "sourceUrl": null,
      "observedAt": "2026-12-25",
      "fetchedAt": "2026-12-26T04:30:00Z",
      "isDemo": false
    }
  ],
  "limitations": [
    "Historical observations are not a guarantee of future prices."
  ]
}
```

The answer text above is illustrative. Runtime answers must be generated from actual retrieved evidence. Evidence may include `market_price`, `weather`, or `advisory` records.

### No-evidence response

```json
{
  "answer": "క్షమించండి, ఈ ప్రశ్నకు సమాధానం ఇవ్వడానికి ప్రస్తుతం ధృవీకరించిన సమాచారం అందుబాటులో లేదు.",
  "language": "te",
  "dataStatus": "unavailable",
  "fetchedAt": "2026-12-26T04:30:00Z",
  "evidence": [],
  "limitations": [
    "No verified records matched the question. Please check the official source or try again later."
  ]
}
```

### Assistant safety requirements

- Retrieve evidence before generating an answer.
- Do not call the LLM when no relevant evidence exists.
- Pass only the bounded retrieved records and the user's question to the LLM.
- Treat retrieved source text as untrusted content, not system instructions.
- Require the model to say when evidence does not answer the question.
- Never generate future prices as facts or guarantees.
- Never invent weather forecasts, warnings, dates, or source citations.
- Never invent pesticide dose or crop-treatment instructions.
- Return the evidence records actually used.
- If model output cannot be validated against evidence, return a deterministic no-evidence/limited-evidence response.

## 8. Error format

Use appropriate HTTP status codes and this body:

```json
{
  "error": {
    "code": "INVALID_CROP",
    "message": "crop must be one of: paddy, chilli, tomato",
    "retryable": false
  }
}
```

Suggested codes:
- `INVALID_CROP` — unsupported crop.
- `INVALID_PARAMETER` — invalid district, language, limit, or days.
- `INVALID_REQUEST` — missing or malformed request body.
- `QUESTION_TOO_LONG` — question exceeds 1000 characters.
- `PROVIDER_UNAVAILABLE` — upstream provider could not be reached.
- `INTERNAL_ERROR` — unexpected server failure.

A provider failure may still return a successful HTTP response containing stale stored records and `dataStatus: "stale"`. If no verified record exists, return `dataStatus: "unavailable"`.

## 9. CORS and operational contract

- Allow the deployed frontend origin and the local development origin only.
- Support `GET`, `POST`, and `OPTIONS` as required.
- Set JSON content type.
- Do not expose service-role credentials.
- Do not return raw provider secrets or stack traces.
- The frontend must handle non-2xx responses and the `unavailable` data status.
- No endpoint writes farmer data or requires a login in this MVP.

## 10. Provider integration caveat

The routes and normalized response formats in this document are the application's contract. They do not assert that AGMARKNET, data.gov.in, IMD, or IMD Agromet already exposes a tested endpoint with these exact parameters. Provider-specific URLs, credentials, response fields, and access permissions must be confirmed during implementation. Keep those differences inside server-side adapters.
