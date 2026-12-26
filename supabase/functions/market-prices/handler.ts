/**
 * Pure request handler for GET /market-prices.
 * Aligned with API_CONTRACT.md and DATABASE_SCHEMA.md.
 *
 * Freshness policy (per ARCHITECTURE.md §8):
 * - No hardcoded freshness threshold is invented here.
 * - Defaults conservatively to `stale` when `MARKET_PRICE_STALE_AFTER_MS` is unset or invalid.
 * - When a strictly positive integer threshold is configured, BOTH `observed_on` and
 *   `fetched_at` must be valid and within the threshold to classify as `live`.
 * - Invalid timestamps always fail conservatively to `stale`.
 * - When demo and non-demo rows are mixed, top-level `dataStatus` is `demo`.
 */

import { buildCorsHeaders, handleCorsPreflight, rejectDisallowedOrigin } from "../_shared/cors.ts";
import { errorFromException, errorResponse, jsonResponse } from "../_shared/response.ts";
import {
  SUPPORTED_DISTRICT,
  SUPPORTED_STATE,
  type CropCode,
  type DataStatus,
  type MarketPriceObservation,
  type MarketPriceResponse,
  type SourceInfo,
} from "../_shared/types.ts";
import {
  parseBooleanParam,
  parseCropParam,
  parseDistrictParam,
  parseLimitParam,
} from "../_shared/validation.ts";

export interface JoinedDataSourceRow {
  code: string;
  name: string;
  base_url: string | null;
  attribution_text: string | null;
}

export interface MarketPriceObservationRow {
  id: string;
  crop: CropCode;
  state: string;
  district: string;
  market: string;
  commodity: string;
  variety: string | null;
  grade: string | null;
  observed_on: string;
  min_price: number | string | null;
  modal_price: number | string | null;
  max_price: number | string | null;
  currency: "INR";
  unit: string | null;
  fetched_at: string;
  is_demo: boolean;
  data_sources: JoinedDataSourceRow | JoinedDataSourceRow[] | null;
}

export interface MarketPriceQuery {
  crop: CropCode;
  district: typeof SUPPORTED_DISTRICT;
  limit: number;
  includeDemo: boolean;
}

export interface MarketPriceRepository {
  fetchObservations(query: MarketPriceQuery): Promise<MarketPriceObservationRow[]>;
}

export interface MarketPricesHandlerDeps {
  repository: MarketPriceRepository;
  now?: () => Date;
  allowedOrigins?: string[];
  /**
   * Optional approved freshness threshold in milliseconds (strictly positive integer).
   * When undefined or invalid, handler conservatively classifies non-demo rows as `stale`.
   */
  staleAfterMs?: number;
}

export function parseStaleAfterMs(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return undefined;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return undefined;
  return parsed;
}

function toNullableNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  const numeric = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function parseIsoTimestampMs(value: string | null | undefined): number | null {
  if (!value || typeof value !== "string") return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseDateOnlyMs(value: string | null | undefined): number | null {
  if (!value || typeof value !== "string") return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed) ? parsed : null;
}

function unwrapDataSource(
  joined: JoinedDataSourceRow | JoinedDataSourceRow[] | null,
): JoinedDataSourceRow | null {
  if (!joined) return null;
  if (Array.isArray(joined)) return joined[0] ?? null;
  return joined;
}

function resolveNewestFetchedAt(observations: MarketPriceObservation[], now: Date): string {
  let newestMs: number | null = null;
  let newestRaw: string | null = null;

  for (const obs of observations) {
    const parsed = parseIsoTimestampMs(obs.fetchedAt);
    if (parsed !== null && (newestMs === null || parsed > newestMs)) {
      newestMs = parsed;
      newestRaw = obs.fetchedAt;
    }
  }

  return newestRaw ?? now.toISOString();
}

function classifyFreshness(
  observations: MarketPriceObservation[],
  now: Date,
  staleAfterMs?: number,
): { dataStatus: DataStatus; message: string | null } {
  if (observations.length === 0) {
    return {
      dataStatus: "unavailable",
      message: "No verified market-price observations are currently available.",
    };
  }

  const hasDemo = observations.some((obs) => obs.isDemo);
  const nonDemoObservations = observations.filter((obs) => !obs.isDemo);

  if (hasDemo) {
    if (nonDemoObservations.length > 0) {
      return {
        dataStatus: "demo",
        message:
          "DEMO DATA — NOT LIVE. Response contains both real and demo records; check each observation's isDemo field.",
      };
    }
    return {
      dataStatus: "demo",
      message: "DEMO DATA — NOT LIVE",
    };
  }

  // Conservative default: never label unverified freshness as live.
  if (staleAfterMs === undefined || !Number.isSafeInteger(staleAfterMs) || staleAfterMs <= 0) {
    return {
      dataStatus: "stale",
      message:
        "Freshness threshold is not configured yet. Showing stored observations with actual observedOn and fetchedAt timestamps.",
    };
  }

  let newestFetchedMs: number | null = null;
  let newestObservedMs: number | null = null;

  for (const obs of nonDemoObservations) {
    const fetchedMs = parseIsoTimestampMs(obs.fetchedAt);
    const observedMs = parseDateOnlyMs(obs.observedOn);

    // Invalid timestamps fail conservatively to stale.
    if (fetchedMs === null || observedMs === null) {
      return {
        dataStatus: "stale",
        message:
          "One or more observation timestamps could not be verified. Showing stored observations conservatively as stale.",
      };
    }

    if (newestFetchedMs === null || fetchedMs > newestFetchedMs) newestFetchedMs = fetchedMs;
    if (newestObservedMs === null || observedMs > newestObservedMs) newestObservedMs = observedMs;
  }

  if (newestFetchedMs === null || newestObservedMs === null) {
    return {
      dataStatus: "stale",
      message: "Observation timestamps could not be verified; showing stored data as stale.",
    };
  }

  const nowMs = now.getTime();
  const isFetchedStale = nowMs - newestFetchedMs > staleAfterMs;
  const isObservedStale = nowMs - newestObservedMs > staleAfterMs;

  if (isFetchedStale || isObservedStale) {
    return {
      dataStatus: "stale",
      message:
        "Showing the latest stored verified observations; newer data is not yet available within the configured freshness threshold.",
    };
  }

  return { dataStatus: "live", message: null };
}

function normalizeRows(rows: MarketPriceObservationRow[]): {
  observations: MarketPriceObservation[];
  sources: SourceInfo[];
} {
  const sourceMap = new Map<string, SourceInfo>();
  const observations: MarketPriceObservation[] = [];

  for (const row of rows) {
    const source = unwrapDataSource(row.data_sources);
    if (!source) {
      // Never synthesize source identity if a source record is missing.
      throw new Error("Market price observation is missing linked data_sources record.");
    }

    if (!sourceMap.has(source.code)) {
      sourceMap.set(source.code, {
        sourceId: source.code,
        name: source.name,
        url: source.base_url ?? null,
        attribution: source.attribution_text ?? null,
      });
    }

    observations.push({
      id: row.id,
      market: row.market,
      commodity: row.commodity,
      variety: row.variety ?? null,
      grade: row.grade ?? null,
      observedOn: row.observed_on,
      minPrice: toNullableNumber(row.min_price),
      modalPrice: toNullableNumber(row.modal_price),
      maxPrice: toNullableNumber(row.max_price),
      currency: row.currency,
      unit: row.unit ?? null,
      sourceId: source.code,
      sourceName: source.name,
      sourceUrl: source.base_url ?? null,
      fetchedAt: row.fetched_at,
      isDemo: row.is_demo,
    });
  }

  return {
    observations,
    sources: Array.from(sourceMap.values()),
  };
}

export async function handleMarketPricesRequest(
  request: Request,
  deps: MarketPricesHandlerDeps,
): Promise<Response> {
  const preflight = handleCorsPreflight(request, deps.allowedOrigins);
  if (preflight) return preflight;

  const disallowedOrigin = rejectDisallowedOrigin(request, deps.allowedOrigins);
  if (disallowedOrigin) return disallowedOrigin;

  const corsHeaders = buildCorsHeaders(request, deps.allowedOrigins);

  if (request.method !== "GET") {
    return errorResponse(
      {
        code: "INVALID_REQUEST",
        message: "Only GET method is supported for /market-prices.",
        retryable: false,
      },
      {
        status: 405,
        corsHeaders,
        headers: { Allow: "GET, OPTIONS" },
      },
    );
  }

  try {
    const url = new URL(request.url);
    const crop = parseCropParam(url.searchParams.get("crop"), { required: true });
    const district = parseDistrictParam(url.searchParams.get("district"));
    const limit = parseLimitParam(url.searchParams.get("limit"));
    const includeDemo = parseBooleanParam(url.searchParams.get("includeDemo"), false);

    const rows = await deps.repository.fetchObservations({
      crop,
      district,
      limit,
      includeDemo,
    });

    const now = (deps.now ?? (() => new Date()))();
    const { observations, sources } = normalizeRows(rows);
    const { dataStatus, message } = classifyFreshness(observations, now, deps.staleAfterMs);
    const fetchedAt = resolveNewestFetchedAt(observations, now);

    const responseBody: MarketPriceResponse = {
      dataStatus,
      district,
      state: SUPPORTED_STATE,
      crop,
      fetchedAt,
      observations,
      sources,
      message,
    };

    return jsonResponse(responseBody, { status: 200, corsHeaders });
  } catch (error) {
    return errorFromException(error, corsHeaders);
  }
}
