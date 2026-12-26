/**
 * Shared pure helpers for market-data Edge Functions (`market-prices`, `price-trends`).
 * Aligned with API_CONTRACT.md, DATABASE_SCHEMA.md, and ARCHITECTURE.md §8.
 * Compatible with both Deno 2 Edge Functions and Vitest.
 */

import type { DataStatus, SourceInfo } from "./types.ts";

const MS_PER_UTC_DAY = 24 * 60 * 60 * 1000;

/**
 * Small tolerance for clock skew between database/provider clocks and Edge runtime.
 * Timestamps further in the future than this are classified conservatively as `stale`.
 */
export const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;

const ISO_TIMESTAMP_WITH_TZ_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-](\d{2}):(\d{2}))$/;

export interface JoinedDataSourceRow {
  code: string;
  name: string;
  base_url: string | null;
  attribution_text: string | null;
}

export interface FreshnessCandidate {
  observedOn: string;
  fetchedAt: string;
  isDemo: boolean;
}

export interface FreshnessMessages {
  empty?: string;
  mixedDemo?: string;
  demoOnly?: string;
  missingThreshold?: string;
  invalidTimestamp?: string;
  futureTimestamp?: string;
  stale?: string;
  live?: string | null;
}

const DEFAULT_FRESHNESS_MESSAGES: Required<FreshnessMessages> = {
  empty: "No verified market-price observations are currently available.",
  mixedDemo:
    "DEMO DATA — NOT LIVE. Response contains both real and demo records; check each observation's isDemo field.",
  demoOnly: "DEMO DATA — NOT LIVE",
  missingThreshold:
    "Freshness threshold is not configured yet. Showing stored observations with actual observedOn and fetchedAt timestamps.",
  invalidTimestamp:
    "One or more observation timestamps could not be verified. Showing stored observations conservatively as stale.",
  futureTimestamp:
    "One or more observation timestamps are in the future beyond the allowed clock skew. Showing stored observations conservatively as stale.",
  stale:
    "Showing the latest stored verified observations; newer data is not yet available within the configured freshness threshold.",
  live: null,
};

export function parseStaleAfterMs(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return undefined;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return undefined;
  return parsed;
}

export function toNullableNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  const numeric = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

/**
 * Strictly parses an ISO 8601 datetime string with an explicit timezone (`Z` or `±HH:MM`).
 * Rejects date-only strings, timestamps without timezone, human-readable dates, and
 * rolled-over impossible calendar/time values (e.g. 2026-02-30T12:00:00Z).
 */
export function parseIsoTimestampMs(value: string | null | undefined): number | null {
  if (!value || typeof value !== "string") return null;
  const match = ISO_TIMESTAMP_WITH_TZ_REGEX.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const tz = match[7];

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;

  // Reject impossible calendar dates (e.g. 2026-02-30, 2026-04-31).
  const calendarCheck = new Date(Date.UTC(year, month - 1, day));
  if (
    calendarCheck.getUTCFullYear() !== year ||
    calendarCheck.getUTCMonth() !== month - 1 ||
    calendarCheck.getUTCDate() !== day
  ) {
    return null;
  }

  if (tz !== "Z") {
    const tzHour = Number(match[8]);
    const tzMinute = Number(match[9]);
    if (tzHour > 23 || tzMinute > 59) return null;
  }

  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseDateOnlyMs(value: string | null | undefined): number | null {
  if (!value || typeof value !== "string") return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = Date.parse(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(parsed)) return null;
  // Reject rolled-over impossible calendar dates (e.g. 2026-02-30).
  return new Date(parsed).toISOString().slice(0, 10) === value ? parsed : null;
}

export function formatUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Returns an inclusive UTC calendar-date range ending on `now`'s UTC date.
 * Example: `now = 2026-12-26T06:00:00.000Z`, `days = 7` -> `{ from: "2026-12-20", to: "2026-12-26" }`.
 */
export function calculateUtcDateRange(now: Date, days: number): { from: string; to: string } {
  if (!Number.isInteger(days) || days < 1) {
    throw new Error("days must be a positive integer");
  }

  const endOfUtcDayMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const startOfUtcDayMs = endOfUtcDayMs - (days - 1) * MS_PER_UTC_DAY;

  return {
    from: formatUtcDate(new Date(startOfUtcDayMs)),
    to: formatUtcDate(new Date(endOfUtcDayMs)),
  };
}

export function unwrapDataSource(
  joined: JoinedDataSourceRow | JoinedDataSourceRow[] | null,
): JoinedDataSourceRow | null {
  if (!joined) return null;
  if (Array.isArray(joined)) return joined[0] ?? null;
  return joined;
}

export function requireDataSource(
  joined: JoinedDataSourceRow | JoinedDataSourceRow[] | null,
  context: string,
): JoinedDataSourceRow {
  const source = unwrapDataSource(joined);
  if (!source) {
    // Never synthesize source identity if a source record is missing.
    throw new Error(`${context} is missing linked data_sources record.`);
  }
  return source;
}

export function addUniqueSource(
  sourceMap: Map<string, SourceInfo>,
  source: JoinedDataSourceRow,
): void {
  if (!sourceMap.has(source.code)) {
    sourceMap.set(source.code, {
      sourceId: source.code,
      name: source.name,
      url: source.base_url ?? null,
      attribution: source.attribution_text ?? null,
    });
  }
}

export function resolveNewestFetchedAt(
  records: ReadonlyArray<{ fetchedAt: string }>,
  now: Date,
): string {
  let newestMs: number | null = null;

  for (const record of records) {
    const parsed = parseIsoTimestampMs(record.fetchedAt);
    if (parsed !== null && (newestMs === null || parsed > newestMs)) {
      newestMs = parsed;
    }
  }

  return newestMs !== null ? new Date(newestMs).toISOString() : now.toISOString();
}

export function classifyMarketFreshness(
  records: ReadonlyArray<FreshnessCandidate>,
  now: Date,
  staleAfterMs?: number,
  messages: FreshnessMessages = {},
): { dataStatus: DataStatus; message: string | null } {
  const resolved = { ...DEFAULT_FRESHNESS_MESSAGES, ...messages };

  if (records.length === 0) {
    return {
      dataStatus: "unavailable",
      message: resolved.empty,
    };
  }

  const hasDemo = records.some((record) => record.isDemo);
  const nonDemoRecords = records.filter((record) => !record.isDemo);

  if (hasDemo) {
    if (nonDemoRecords.length > 0) {
      return {
        dataStatus: "demo",
        message: resolved.mixedDemo,
      };
    }
    return {
      dataStatus: "demo",
      message: resolved.demoOnly,
    };
  }

  // Conservative default: never label unverified freshness as live.
  if (staleAfterMs === undefined || !Number.isSafeInteger(staleAfterMs) || staleAfterMs <= 0) {
    return {
      dataStatus: "stale",
      message: resolved.missingThreshold,
    };
  }

  const nowMs = now.getTime();
  if (!Number.isFinite(nowMs)) {
    return {
      dataStatus: "stale",
      message: resolved.invalidTimestamp,
    };
  }

  let newestFetchedMs: number | null = null;
  let newestObservedMs: number | null = null;

  for (const record of nonDemoRecords) {
    const fetchedMs = parseIsoTimestampMs(record.fetchedAt);
    const observedMs = parseDateOnlyMs(record.observedOn);

    // Invalid timestamps fail conservatively to stale.
    if (fetchedMs === null || observedMs === null) {
      return {
        dataStatus: "stale",
        message: resolved.invalidTimestamp,
      };
    }

    // Timestamps beyond the allowed clock-skew window fail conservatively to stale.
    if (fetchedMs - nowMs > MAX_CLOCK_SKEW_MS || observedMs - nowMs > MAX_CLOCK_SKEW_MS) {
      return {
        dataStatus: "stale",
        message: resolved.futureTimestamp,
      };
    }

    if (newestFetchedMs === null || fetchedMs > newestFetchedMs) newestFetchedMs = fetchedMs;
    if (newestObservedMs === null || observedMs > newestObservedMs) newestObservedMs = observedMs;
  }

  if (newestFetchedMs === null || newestObservedMs === null) {
    return {
      dataStatus: "stale",
      message: resolved.invalidTimestamp,
    };
  }

  const isFetchedStale = nowMs - newestFetchedMs > staleAfterMs;
  const isObservedStale = nowMs - newestObservedMs > staleAfterMs;

  if (isFetchedStale || isObservedStale) {
    return {
      dataStatus: "stale",
      message: resolved.stale,
    };
  }

  return { dataStatus: "live", message: resolved.live };
}
