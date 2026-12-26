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

import {
  addUniqueSource,
  classifyMarketFreshness,
  requireDataSource,
  resolveNewestFetchedAt,
  toNullableNumber,
  type JoinedDataSourceRow,
} from "../_shared/market-helpers.ts";
import { buildCorsHeaders, handleCorsPreflight, rejectDisallowedOrigin } from "../_shared/cors.ts";
import { errorFromException, errorResponse, jsonResponse } from "../_shared/response.ts";
import {
  SUPPORTED_DISTRICT,
  SUPPORTED_STATE,
  type CropCode,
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

export { parseStaleAfterMs, type JoinedDataSourceRow } from "../_shared/market-helpers.ts";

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

function normalizeRows(rows: MarketPriceObservationRow[]): {
  observations: MarketPriceObservation[];
  sources: SourceInfo[];
} {
  const sourceMap = new Map<string, SourceInfo>();
  const observations: MarketPriceObservation[] = [];

  for (const row of rows) {
    const source = requireDataSource(row.data_sources, "Market price observation");
    addUniqueSource(sourceMap, source);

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
    const { dataStatus, message } = classifyMarketFreshness(observations, now, deps.staleAfterMs);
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
