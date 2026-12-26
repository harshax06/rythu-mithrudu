/**
 * Supabase Edge Function: GET /functions/v1/price-trends
 * Deno 2 entrypoint using server-side service-role client.
 */

import { getOptionalEnv } from "../_shared/env.ts";
import { parseStaleAfterMs } from "../_shared/market-helpers.ts";
import { createServiceRoleClient } from "../_shared/supabase.ts";
import {
  MAX_PRICE_TREND_ROWS,
  handlePriceTrendsRequest,
  type PriceTrendObservationRow,
  type PriceTrendQuery,
  type PriceTrendQueryResult,
  type PriceTrendRepository,
} from "./handler.ts";

function readConfiguredStaleAfterMs(): number | undefined {
  // Unset by default: do not invent a freshness threshold before provider cadence is approved.
  // Invalid values log a warning and fail conservatively to `stale`.
  const raw = getOptionalEnv("MARKET_PRICE_STALE_AFTER_MS");
  if (!raw) return undefined;
  const parsed = parseStaleAfterMs(raw);
  if (parsed === undefined) {
    console.warn("Invalid MARKET_PRICE_STALE_AFTER_MS configuration; defaulting to stale status.");
  }
  return parsed;
}

const repository: PriceTrendRepository = {
  async fetchTrendObservations(query: PriceTrendQuery): Promise<PriceTrendQueryResult> {
    const supabase = createServiceRoleClient();

    let dbQuery = supabase
      .from("market_price_observations")
      .select(
        `
        observed_on,
        market,
        modal_price,
        currency,
        unit,
        fetched_at,
        is_demo,
        data_sources!inner (
          code,
          name,
          base_url,
          attribution_text
        )
      `,
        { count: "exact" },
      )
      .eq("crop", query.crop)
      .eq("district", query.district)
      .gte("observed_on", query.from)
      .lte("observed_on", query.to)
      .order("observed_on", { ascending: true })
      .order("fetched_at", { ascending: false })
      .limit(MAX_PRICE_TREND_ROWS);

    if (!query.includeDemo) {
      dbQuery = dbQuery.eq("is_demo", false);
    }

    const { data, count, error } = await dbQuery;
    if (error) {
      console.error("price-trends query failed:", error.code ?? "UNKNOWN");
      throw new Error("Database query failed");
    }

    return {
      rows: (data ?? []) as PriceTrendObservationRow[],
      totalCount: count,
    };
  },
};

Deno.serve(async (request: Request) => {
  const staleAfterMs = readConfiguredStaleAfterMs();
  return await handlePriceTrendsRequest(request, {
    repository,
    ...(staleAfterMs !== undefined ? { staleAfterMs } : {}),
  });
});
