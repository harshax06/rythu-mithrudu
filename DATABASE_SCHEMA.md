# Rythu Mithrudu — Database Schema

**Database:** Supabase PostgreSQL  
**Region scope:** Guntur district, Andhra Pradesh  
**Canonical crops:** `paddy`, `chilli`, `tomato`

## 1. Design rules

- Store normalized provider observations, not frontend-specific display strings.
- Store source identity and retrieval time with every factual record.
- Keep provider observation/issue time separate from application `fetched_at`.
- Preserve original units and source labels.
- Use `is_demo` to distinguish seeded examples from provider data.
- Do not store user accounts, profiles, voice recordings, or assistant chat history in this MVP.
- All timestamps are `timestamptz`; API responses serialize them as ISO 8601 UTC strings.

## 2. Entity relationship overview

```mermaid
erDiagram
    DATA_SOURCES ||--o{ MARKET_PRICE_OBSERVATIONS : supplies
    DATA_SOURCES ||--o{ WEATHER_RECORDS : supplies
    DATA_SOURCES ||--o{ ADVISORY_RECORDS : supplies

    DATA_SOURCES {
        uuid id PK
        text code UK
        text name
        text data_domain
        text base_url
        boolean is_active
    }
    MARKET_PRICE_OBSERVATIONS {
        uuid id PK
        uuid source_id FK
        text crop
        text district
        text market
        text commodity
        date observed_on
        numeric min_price
        numeric modal_price
        numeric max_price
        text unit
        boolean is_demo
    }
    WEATHER_RECORDS {
        uuid id PK
        uuid source_id FK
        text district
        text record_type
        timestamptz issued_at
        timestamptz valid_from
        timestamptz valid_to
        jsonb payload
        boolean is_demo
    }
    ADVISORY_RECORDS {
        uuid id PK
        uuid source_id FK
        text crop
        text district
        text language
        text title
        text content
        timestamptz issued_at
        boolean is_demo
    }
```

## 3. Canonical crop values

The `crop` column must be one of:
- `paddy`
- `chilli`
- `tomato`

The UI may show Telugu labels, but it sends and receives these canonical values.

## 4. SQL migration

```sql
create extension if not exists pgcrypto;

create table if not exists public.data_sources (
    id uuid primary key default gen_random_uuid(),
    code text not null unique,
    name text not null,
    data_domain text not null check (
        data_domain in ('market', 'weather', 'advisory')
    ),
    base_url text,
    attribution_text text,
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.market_price_observations (
    id uuid primary key default gen_random_uuid(),
    source_id uuid not null references public.data_sources(id),
    source_record_id text,
    crop text not null check (crop in ('paddy', 'chilli', 'tomato')),
    state text not null default 'Andhra Pradesh',
    district text not null default 'Guntur',
    market text not null,
    commodity text not null,
    variety text,
    grade text,
    observed_on date not null,
    min_price numeric(14, 2),
    modal_price numeric(14, 2),
    max_price numeric(14, 2),
    currency text not null default 'INR' check (currency = 'INR'),
    unit text,
    fetched_at timestamptz not null default now(),
    is_demo boolean not null default false,
    raw_metadata jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    constraint market_price_nonnegative check (
        (min_price is null or min_price >= 0) and
        (modal_price is null or modal_price >= 0) and
        (max_price is null or max_price >= 0)
    )
);

create index if not exists idx_market_crop_district_date
    on public.market_price_observations (crop, district, observed_on desc);

create index if not exists idx_market_fetched_at
    on public.market_price_observations (fetched_at desc);

create unique index if not exists uq_market_source_record
    on public.market_price_observations (source_id, source_record_id)
    where source_record_id is not null;

create table if not exists public.weather_records (
    id uuid primary key default gen_random_uuid(),
    source_id uuid not null references public.data_sources(id),
    source_record_id text,
    state text not null default 'Andhra Pradesh',
    district text not null default 'Guntur',
    location_name text,
    record_type text not null check (
        record_type in ('observation', 'forecast', 'warning')
    ),
    issued_at timestamptz,
    observed_at timestamptz,
    valid_from timestamptz,
    valid_to timestamptz,
    summary text,
    payload jsonb not null default '{}'::jsonb,
    fetched_at timestamptz not null default now(),
    is_demo boolean not null default false,
    created_at timestamptz not null default now(),
    constraint weather_validity_order check (
        valid_from is null or valid_to is null or valid_to >= valid_from
    )
);

create index if not exists idx_weather_district_issued
    on public.weather_records (district, issued_at desc);

create index if not exists idx_weather_type_validity
    on public.weather_records (record_type, valid_from, valid_to);

create unique index if not exists uq_weather_source_record
    on public.weather_records (source_id, source_record_id)
    where source_record_id is not null;

create table if not exists public.advisory_records (
    id uuid primary key default gen_random_uuid(),
    source_id uuid not null references public.data_sources(id),
    source_record_id text,
    crop text not null check (crop in ('paddy', 'chilli', 'tomato')),
    state text not null default 'Andhra Pradesh',
    district text not null default 'Guntur',
    language text not null default 'te' check (language in ('te', 'en')),
    title text not null,
    content text not null,
    issued_at timestamptz,
    valid_from timestamptz,
    valid_to timestamptz,
    source_url text,
    fetched_at timestamptz not null default now(),
    is_demo boolean not null default false,
    created_at timestamptz not null default now(),
    constraint advisory_validity_order check (
        valid_from is null or valid_to is null or valid_to >= valid_from
    )
);

create index if not exists idx_advisory_crop_district_issued
    on public.advisory_records (crop, district, issued_at desc);

create unique index if not exists uq_advisory_source_record_language
    on public.advisory_records (source_id, source_record_id, language)
    where source_record_id is not null;

alter table public.data_sources enable row level security;
alter table public.market_price_observations enable row level security;
alter table public.weather_records enable row level security;
alter table public.advisory_records enable row level security;

-- MVP access pattern: Edge Functions use server-side credentials.
-- Do not add anonymous INSERT/UPDATE/DELETE policies.
-- The browser must not query these tables directly.
```

## 5. Column definitions

### `data_sources`

| Column | Meaning |
|---|---|
| `id` | Internal source UUID |
| `code` | Stable code such as `agmarknet`, `data_gov_in`, `imd_weather`, `imd_agromet` |
| `name` | Human-readable provider name |
| `data_domain` | `market`, `weather`, or `advisory` |
| `base_url` | Official dataset/product landing URL, if known |
| `attribution_text` | Attribution wording required by the provider, if applicable |
| `is_active` | Whether adapter use is enabled |

### `market_price_observations`

- `crop`: canonical crop code.
- `market`: source-provided market/APMC name.
- `commodity`: source-provided commodity name.
- `variety`, `grade`: nullable source fields.
- `observed_on`: provider's market observation date.
- `min_price`, `modal_price`, `max_price`: provider values; nullable independently.
- `unit`: source-supplied quantity unit; do not assume a default.
- `fetched_at`: time the application retrieved/stored the record.
- `is_demo`: true only for seeded/sample records.
- `raw_metadata`: limited provider metadata needed for traceability; do not store secrets.

### `weather_records`

- `record_type`: `observation`, `forecast`, or `warning`.
- `issued_at`: provider issue/publication time, if supplied.
- `observed_at`: observation time, if supplied.
- `valid_from`, `valid_to`: provider validity window, if supplied.
- `summary`: concise source-derived summary.
- `payload`: provider fields preserved as JSON for display/normalization.
- `fetched_at`: application retrieval time.
- `is_demo`: true only for seeded/sample records.

### `advisory_records`

- `crop`: canonical crop code.
- `language`: `te` or `en`.
- `title`, `content`: source-derived advisory content or faithful translation.
- `issued_at`, `valid_from`, `valid_to`: provider metadata where available.
- `source_url`: official bulletin/page link when available.
- `is_demo`: true only for seeded/sample records.

## 6. Source seed records

Create source rows only for providers actually selected and tested. Example identifiers:

| `code` | `name` | `data_domain` |
|---|---|---|
| `agmarknet` | AGMARKNET | `market` |
| `data_gov_in` | data.gov.in | `market` |
| `imd_weather` | India Meteorological Department | `weather` |
| `imd_agromet` | IMD Agromet | `advisory` |

These are source registry examples, not confirmation that an API endpoint or dataset is accessible.

## 7. Demo data policy

If sample records are needed for layout testing:
- Set `is_demo = true`.
- Use obviously illustrative values and dates, or use non-numeric placeholder content if possible.
- Never mix demo and live rows in the same result without marking each row.
- API `dataStatus` must be `demo` when only demo rows are returned.
- UI must show `DEMO DATA — NOT LIVE` next to the content.
- Do not seed demo values that could be mistaken for current market or weather facts.

## 8. Query patterns

Latest market observations:
```sql
select *
from public.market_price_observations
where crop = 'paddy'
  and district = 'Guntur'
order by observed_on desc, fetched_at desc
limit 50;
```

Seven-day historical window (actual observations only):
```sql
select *
from public.market_price_observations
where crop = 'paddy'
  and district = 'Guntur'
  and observed_on >= current_date - 6
  and observed_on <= current_date
  and is_demo = false
order by observed_on asc;
```

Latest district weather records:
```sql
select *
from public.weather_records
where district = 'Guntur'
order by coalesce(issued_at, observed_at, fetched_at) desc
limit 30;
```

Current crop advisories:
```sql
select *
from public.advisory_records
where crop = 'chilli'
  and district = 'Guntur'
  and (valid_to is null or valid_to >= now())
order by issued_at desc nulls last, fetched_at desc
limit 20;
```

## 9. Data retention and cleanup

For the 15-hour MVP, no automated retention job is required. Avoid storing duplicate provider payloads unnecessarily. If cleanup is needed, remove only records after confirming they are demo or superseded records; retain enough provenance to explain displayed observations.
