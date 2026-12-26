/**
 * Supabase Edge Function: GET /functions/v1/market-prices
 * Deno 2 entrypoint using server-side service-role client.
 */

import { getOptionalEnv } from "../_shared/env.ts";
import { createServiceRoleClient } from "../_shared/supabase.ts";
import {
  handleMarketPricesRequest,
  parseStaleAfterMs,
  type MarketPriceObservationRow,
  type MarketPriceQuery,
  type MarketPriceRepository,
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

const repository: MarketPriceRepository = {
  async fetchObservations(query: MarketPriceQuery): Promise<MarketPriceObservationRow[]> {
    const supabase = createServiceRoleClient();

    let dbQuery = supabase
      .from("market_price_observations")
      .select(
        `
        id,
        crop,
        state,
        district,
        market,
        commodity,
        variety,
        grade,
        observed_on,
        min_price,
        modal_price,
        max_price,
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
      )
      .eq("crop", query.crop)
      .eq("district", query.district)
      .order("observed_on", { ascending: false })
      .order("fetched_at", { ascending: false })
      .limit(query.limit);

    if (!query.includeDemo) {
      dbQuery = dbQuery.eq("is_demo", false);
    }

    const { data, error } = await dbQuery;
    if (error) {
      console.error("market-prices query failed:", error.code ?? "UNKNOWN");
      throw new Error("Database query failed");
    }

    return (data ?? []) as MarketPriceObservationRow[];
  },
};

Deno.serve(async (request: Request) => {
  const staleAfterMs = readConfiguredStaleAfterMs();
  return await handleMarketPricesRequest(request, {
    repository,
    ...(staleAfterMs !== undefined ? { staleAfterMs } : {}),
  });
});
