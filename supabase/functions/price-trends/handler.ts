/**
 * Pure request handler for GET /price-trends.
 * Aligned with API_CONTRACT.md §4 and DATABASE_SCHEMA.md.
 *
 * Freshness policy (per ARCHITECTURE.md §8):
 * - Reuses shared market-helpers.ts for conservative stale/demo/live classification.
 * - Defaults conservatively to `stale` when `MARKET_PRICE_STALE_AFTER_MS` is unset or invalid.
 * - Never invents missing dates or estimates missing prices.
 */

import { buildCorsHeaders, handleCorsPreflight, rejectDisallowedOrigin } from "../_shared/cors.ts";
import {
  addUniqueSource,
  calculateUtcDateRange,
  classifyMarketFreshness,
  requireDataSource,
  resolveNewestFetchedAt,
  toNullableNumber,
  type FreshnessCandidate,
  type JoinedDataSourceRow,
} from "../_shared/market-helpers.ts";
import { errorFromException, errorResponse, jsonResponse } from "../_shared/response.ts";
import {
  SUPPORTED_DISTRICT,
  SUPPORTED_STATE,
  type CropCode,
  type PriceTrendPeriod,
  type PriceTrendPoint,
  type PriceTrendResponse,
  type SourceInfo,
} from "../_shared/types.ts";
import {
  parseBooleanParam,
  parseCropParam,
  parseDaysParam,
  parseDistrictParam,
} from "../_shared/validation.ts";

export interface PriceTrendObservationRow {
  observed_on: string;
  market: string;
  modal_price: number | string | null;
  currency: "INR";
  unit: string | null;
  fetched_at: string;
  is_demo: boolean;
  data_sources: JoinedDataSourceRow | JoinedDataSourceRow[] | null;
}

export interface PriceTrendQuery {
  crop: CropCode;
  district: typeof SUPPORTED_DISTRICT;
  from: string;
  to: string;
  includeDemo: boolean;
}

/**
 * Matches PostgREST `max_rows = 1000` in supabase/config.jsonc.
 * Requests returning fewer rows than `totalCount` disclose truncation via `message`.
 */
export const MAX_PRICE_TREND_ROWS = 1000;

export interface PriceTrendQueryResult {
  rows: PriceTrendObservationRow[];
  totalCount?: number | null;
}

export interface PriceTrendRepository {
  fetchTrendObservations(
    query: PriceTrendQuery,
  ): Promise<PriceTrendObservationRow[] | PriceTrendQueryResult>;
}

export interface PriceTrendsHandlerDeps {
  repository: PriceTrendRepository;
  now?: () => Date;
  allowedOrigins?: string[];
  /**
   * Optional approved freshness threshold in milliseconds (strictly positive integer).
   * When undefined or invalid, handler conservatively classifies non-demo rows as `stale`.
   */
  staleAfterMs?: number;
}

function unwrapQueryResult(result: PriceTrendObservationRow[] | PriceTrendQueryResult): {
  rows: PriceTrendObservationRow[];
  totalCount: number | null;
} {
  if (Array.isArray(result)) {
    return { rows: result, totalCount: null };
  }
  return {
    rows: result.rows,
    totalCount:
      typeof result.totalCount === "number" && Number.isFinite(result.totalCount)
        ? result.totalCount
        : null,
  };
}

function normalizeRows(rows: PriceTrendObservationRow[]): {
  points: PriceTrendPoint[];
  freshnessCandidates: FreshnessCandidate[];
  sources: SourceInfo[];
} {
  const sourceMap = new Map<string, SourceInfo>();
  const points: PriceTrendPoint[] = [];
  const freshnessCandidates: FreshnessCandidate[] = [];

  for (const row of rows) {
    const source = requireDataSource(row.data_sources, "Price trend observation");
    addUniqueSource(sourceMap, source);

    points.push({
      observedOn: row.observed_on,
      market: row.market,
      modalPrice: toNullableNumber(row.modal_price),
      currency: row.currency,
      unit: row.unit ?? null,
      sourceId: source.code,
      isDemo: row.is_demo,
    });

    freshnessCandidates.push({
      observedOn: row.observed_on,
      fetchedAt: row.fetched_at,
      isDemo: row.is_demo,
    });
  }

  return {
    points,
    freshnessCandidates,
    sources: Array.from(sourceMap.values()),
  };
}

export async function handlePriceTrendsRequest(
  request: Request,
  deps: PriceTrendsHandlerDeps,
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
        message: "Only GET method is supported for /price-trends.",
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
    const days = parseDaysParam(url.searchParams.get("days"));
    const includeDemo = parseBooleanParam(url.searchParams.get("includeDemo"), false);

    const now = (deps.now ?? (() => new Date()))();
    const { from, to } = calculateUtcDateRange(now, days);
    const period: PriceTrendPeriod = {
      from,
      to,
      label: `Historical prices — last ${days} calendar days`,
    };

    const result = await deps.repository.fetchTrendObservations({
      crop,
      district,
      from,
      to,
      includeDemo,
    });
    const { rows, totalCount } = unwrapQueryResult(result);

    const { points, freshnessCandidates, sources } = normalizeRows(rows);
    const { dataStatus, message: baseMessage } = classifyMarketFreshness(
      freshnessCandidates,
      now,
      deps.staleAfterMs,
      {
        empty: `No verified price-trend observations are currently available for the last ${days} calendar days.`,
        mixedDemo:
          "DEMO DATA — NOT LIVE. Response contains both real and demo records; check each point's isDemo field.",
        missingThreshold:
          "Freshness threshold is not configured yet. Only dates with stored observations are included; missing dates are not estimated.",
        invalidTimestamp:
          "One or more observation timestamps could not be verified. Showing stored trend points conservatively as stale.",
        futureTimestamp:
          "One or more observation timestamps are in the future beyond the allowed clock skew. Showing stored trend points conservatively as stale.",
        stale:
          "Showing stored verified trend points; newer data is not yet available within the configured freshness threshold. Missing dates are not estimated.",
        live: "Only dates with verified observations are included. Missing dates are not estimated.",
      },
    );
    const isTruncated = totalCount !== null && totalCount > rows.length;
    const truncationNotice = isTruncated
      ? `Results limited to ${rows.length} of ${totalCount} matching observations (maximum ${MAX_PRICE_TREND_ROWS} rows).`
      : null;
    const message = truncationNotice
      ? baseMessage
        ? `${baseMessage} ${truncationNotice}`
        : truncationNotice
      : baseMessage;
    const fetchedAt = resolveNewestFetchedAt(freshnessCandidates, now);

    const responseBody: PriceTrendResponse = {
      dataStatus,
      district,
      state: SUPPORTED_STATE,
      crop,
      period,
      fetchedAt,
      points,
      sources,
      message,
    };

    return jsonResponse(responseBody, { status: 200, corsHeaders });
  } catch (error) {
    return errorFromException(error, corsHeaders);
  }
}
