-- Rythu Mithrudu — Initial MVP Database Schema
-- Source of truth: DATABASE_SCHEMA.md
-- Scope: Guntur district, Andhra Pradesh | Crops: paddy, chilli, tomato
-- Security: RLS enabled on all 4 tables; zero public/anonymous policies.
-- No fabricated or unverified seed data is inserted in this migration.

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
-- Do not add public SELECT policies.
-- The browser must not query these tables directly.
