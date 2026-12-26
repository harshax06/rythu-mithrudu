import { describe, expect, it, vi } from "vitest";

import {
  MAX_CLOCK_SKEW_MS,
  calculateUtcDateRange,
  classifyMarketFreshness,
  parseDateOnlyMs,
  parseIsoTimestampMs,
} from "../../supabase/functions/_shared/market-helpers.ts";
import {
  MAX_PRICE_TREND_ROWS,
  handlePriceTrendsRequest,
  type PriceTrendObservationRow,
  type PriceTrendRepository,
} from "../../supabase/functions/price-trends/handler.ts";

const FIXED_NOW = new Date("2026-12-26T06:00:00.000Z");
const APPROVED_THRESHOLD_48H = 48 * 60 * 60 * 1000;
const ALLOWED_ORIGINS = ["https://rythu-mithrudu.example"];

function makeRow(overrides: Partial<PriceTrendObservationRow> = {}): PriceTrendObservationRow {
  return {
    observed_on: "2026-12-25",
    market: "Sample Market",
    modal_price: "2250.00",
    currency: "INR",
    unit: "Quintal",
    fetched_at: "2026-12-26T05:30:00.000Z",
    is_demo: false,
    data_sources: {
      code: "agmarknet",
      name: "AGMARKNET",
      base_url: "https://agmarknet.gov.in",
      attribution_text: "Source: AGMARKNET",
    },
    ...overrides,
  };
}

function makeRepo(rows: PriceTrendObservationRow[]): {
  repository: PriceTrendRepository;
  fetchMock: ReturnType<typeof vi.fn>;
} {
  const fetchMock = vi.fn().mockResolvedValue(rows);
  return {
    repository: { fetchTrendObservations: fetchMock },
    fetchMock,
  };
}

describe("Shared market helpers — UTC date range and calendar date parsing", () => {
  it("calculates inclusive UTC calendar-date ranges including year boundaries", () => {
    expect(calculateUtcDateRange(new Date("2026-12-26T06:00:00.000Z"), 7)).toEqual({
      from: "2026-12-20",
      to: "2026-12-26",
    });
    expect(calculateUtcDateRange(new Date("2026-12-26T23:59:59.999Z"), 7)).toEqual({
      from: "2026-12-20",
      to: "2026-12-26",
    });
    expect(calculateUtcDateRange(new Date("2027-01-02T00:01:00.000Z"), 7)).toEqual({
      from: "2026-12-27",
      to: "2027-01-02",
    });
    expect(calculateUtcDateRange(new Date("2024-03-01T12:00:00.000Z"), 3)).toEqual({
      from: "2024-02-28",
      to: "2024-03-01",
    });
    expect(() => calculateUtcDateRange(FIXED_NOW, 0)).toThrow();
  });

  it("rejects malformed and impossible calendar dates in parseDateOnlyMs", () => {
    expect(parseDateOnlyMs("2026-12-25")).not.toBeNull();
    expect(parseDateOnlyMs("2026-02-30")).toBeNull();
    expect(parseDateOnlyMs("2026-13-01")).toBeNull();
    expect(parseDateOnlyMs("25-12-2026")).toBeNull();
    expect(parseDateOnlyMs(null)).toBeNull();
  });

  it("strictly validates ISO 8601 timestamps with explicit timezone in parseIsoTimestampMs", () => {
    expect(parseIsoTimestampMs("2026-12-26T05:30:00Z")).toBe(
      Date.parse("2026-12-26T05:30:00.000Z"),
    );
    expect(parseIsoTimestampMs("2026-12-26T05:30:00.123Z")).toBe(
      Date.parse("2026-12-26T05:30:00.123Z"),
    );
    expect(parseIsoTimestampMs("2026-12-26T11:00:00+05:30")).toBe(
      Date.parse("2026-12-26T05:30:00.000Z"),
    );
    expect(parseIsoTimestampMs("2026-12-26T01:30:00-04:00")).toBe(
      Date.parse("2026-12-26T05:30:00.000Z"),
    );

    for (const invalid of [
      null,
      undefined,
      "",
      "2026-12-26",
      "2026-12-26 05:30:00",
      "2026-12-26T05:30:00",
      "December 25, 2026",
      "2026",
      "2026-02-30T12:00:00Z",
      "2026-04-31T12:00:00Z",
      "2026-13-01T12:00:00Z",
      "2026-12-26T24:00:00Z",
      "2026-12-26T12:60:00Z",
      "2026-12-26T12:00:60Z",
      "2026-12-26T12:00:00+24:00",
      "2026-12-26T12:00:00+05:60",
    ]) {
      expect(parseIsoTimestampMs(invalid)).toBeNull();
    }
  });
});

describe("GET /price-trends Edge Function handler", () => {
  it("supports each canonical crop and returns exact API_CONTRACT shape with inclusive 7-day UTC period", async () => {
    for (const crop of ["paddy", "chilli", "tomato"] as const) {
      const { repository, fetchMock } = makeRepo([makeRow()]);
      const res = await handlePriceTrendsRequest(
        new Request(`https://fn.test/price-trends?crop=${crop}`, {
          headers: { origin: "https://rythu-mithrudu.example" },
        }),
        {
          repository,
          now: () => FIXED_NOW,
          allowedOrigins: ALLOWED_ORIGINS,
          staleAfterMs: APPROVED_THRESHOLD_48H,
        },
      );

      expect(res.status).toBe(200);
      expect(res.headers.get("vary")).toBe("Origin");
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      expect(res.headers.get("access-control-allow-origin")).toBe("https://rythu-mithrudu.example");
      expect(fetchMock).toHaveBeenCalledWith({
        crop,
        district: "Guntur",
        from: "2026-12-20",
        to: "2026-12-26",
        includeDemo: false,
      });

      const body = await res.json();
      expect(body).toEqual({
        dataStatus: "live",
        district: "Guntur",
        state: "Andhra Pradesh",
        crop,
        period: {
          from: "2026-12-20",
          to: "2026-12-26",
          label: "Historical prices — last 7 calendar days",
        },
        fetchedAt: "2026-12-26T05:30:00.000Z",
        points: [
          {
            observedOn: "2026-12-25",
            market: "Sample Market",
            modalPrice: 2250,
            currency: "INR",
            unit: "Quintal",
            sourceId: "agmarknet",
            isDemo: false,
          },
        ],
        sources: [
          {
            sourceId: "agmarknet",
            name: "AGMARKNET",
            url: "https://agmarknet.gov.in",
            attribution: "Source: AGMARKNET",
          },
        ],
        message:
          "Only dates with verified observations are included. Missing dates are not estimated.",
      });
    }
  });

  it("handles missing/invalid crop, invalid district, invalid days boundaries, and invalid includeDemo without querying DB", async () => {
    const { repository, fetchMock } = makeRepo([]);

    for (const query of ["", "?crop=wheat", "?crop="]) {
      const res = await handlePriceTrendsRequest(
        new Request(`https://fn.test/price-trends${query}`),
        { repository, now: () => FIXED_NOW, allowedOrigins: ALLOWED_ORIGINS },
      );
      expect(res.status).toBe(400);
      expect((await res.json()).error.code).toBe("INVALID_CROP");
    }

    for (const url of [
      "https://fn.test/price-trends?crop=paddy&district=Vijayawada",
      "https://fn.test/price-trends?crop=paddy&days=0",
      "https://fn.test/price-trends?crop=paddy&days=6",
      "https://fn.test/price-trends?crop=paddy&days=8",
      "https://fn.test/price-trends?crop=paddy&days=14",
      "https://fn.test/price-trends?crop=paddy&days=-7",
      "https://fn.test/price-trends?crop=paddy&days=7.0",
      "https://fn.test/price-trends?crop=paddy&days=week",
      "https://fn.test/price-trends?crop=paddy&includeDemo=yes",
    ]) {
      const res = await handlePriceTrendsRequest(new Request(url), {
        repository,
        now: () => FIXED_NOW,
        allowedOrigins: ALLOWED_ORIGINS,
      });
      expect(res.status).toBe(400);
      expect((await res.json()).error.code).toBe("INVALID_PARAMETER");
    }
    expect(fetchMock).not.toHaveBeenCalled();

    // Explicit days=7 and district=Guntur succeed
    const okRes = await handlePriceTrendsRequest(
      new Request(
        "https://fn.test/price-trends?crop=paddy&district=Guntur&days=7&includeDemo=true",
      ),
      { repository, now: () => FIXED_NOW, allowedOrigins: ALLOWED_ORIGINS },
    );
    expect(okRes.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith({
      crop: "paddy",
      district: "Guntur",
      from: "2026-12-20",
      to: "2026-12-26",
      includeDemo: true,
    });
  });

  it("handles empty results honestly with 200 unavailable and zero fabricated dates", async () => {
    const { repository } = makeRepo([]);
    const res = await handlePriceTrendsRequest(
      new Request("https://fn.test/price-trends?crop=tomato"),
      { repository, now: () => FIXED_NOW, allowedOrigins: ALLOWED_ORIGINS },
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      dataStatus: "unavailable",
      district: "Guntur",
      state: "Andhra Pradesh",
      crop: "tomato",
      period: {
        from: "2026-12-20",
        to: "2026-12-26",
        label: "Historical prices — last 7 calendar days",
      },
      fetchedAt: "2026-12-26T06:00:00.000Z",
      points: [],
      sources: [],
      message:
        "No verified price-trend observations are currently available for the last 7 calendar days.",
    });
  });

  it("preserves multiple markets, sparse dates without filling gaps, actual unit/currency, and deduplicates sources", async () => {
    const agmarknetSource = {
      code: "agmarknet",
      name: "AGMARKNET",
      base_url: "https://agmarknet.gov.in",
      attribution_text: "Source: AGMARKNET",
    };
    const dataGovSource = {
      code: "data_gov_in",
      name: "data.gov.in",
      base_url: "https://data.gov.in",
      attribution_text: null,
    };

    const { repository } = makeRepo([
      makeRow({
        observed_on: "2026-12-21",
        market: "Market A",
        modal_price: "2100.50",
        unit: "Quintal",
        fetched_at: "2026-12-22T02:00:00.000Z",
        data_sources: agmarknetSource,
      }),
      makeRow({
        observed_on: "2026-12-21",
        market: "Market B",
        modal_price: "2150.00",
        unit: "Kg",
        fetched_at: "2026-12-22T03:00:00.000Z",
        data_sources: agmarknetSource,
      }),
      makeRow({
        observed_on: "2026-12-25",
        market: "Market A",
        modal_price: "2250.00",
        unit: null,
        fetched_at: "2026-12-25T18:45:00.000Z",
        data_sources: [dataGovSource],
      }),
    ]);

    const res = await handlePriceTrendsRequest(
      new Request("https://fn.test/price-trends?crop=paddy"),
      {
        repository,
        now: () => FIXED_NOW,
        allowedOrigins: ALLOWED_ORIGINS,
        staleAfterMs: APPROVED_THRESHOLD_48H,
      },
    );
    const body = await res.json();

    expect(res.status).toBe(200);
    // Missing dates (20, 22, 23, 24, 26) must not be invented.
    expect(body.points).toHaveLength(3);
    expect(body.points[0]).toEqual({
      observedOn: "2026-12-21",
      market: "Market A",
      modalPrice: 2100.5,
      currency: "INR",
      unit: "Quintal",
      sourceId: "agmarknet",
      isDemo: false,
    });
    expect(body.points[1]).toEqual({
      observedOn: "2026-12-21",
      market: "Market B",
      modalPrice: 2150,
      currency: "INR",
      unit: "Kg",
      sourceId: "agmarknet",
      isDemo: false,
    });
    expect(body.points[2]).toEqual({
      observedOn: "2026-12-25",
      market: "Market A",
      modalPrice: 2250,
      currency: "INR",
      unit: null,
      sourceId: "data_gov_in",
      isDemo: false,
    });
    // Ensure individual trend points do not leak extra non-contract fields.
    expect(Object.keys(body.points[0]).sort()).toEqual([
      "currency",
      "isDemo",
      "market",
      "modalPrice",
      "observedOn",
      "sourceId",
      "unit",
    ]);
    expect(body.fetchedAt).toBe("2026-12-25T18:45:00.000Z");
    expect(body.sources).toEqual([
      {
        sourceId: "agmarknet",
        name: "AGMARKNET",
        url: "https://agmarknet.gov.in",
        attribution: "Source: AGMARKNET",
      },
      {
        sourceId: "data_gov_in",
        name: "data.gov.in",
        url: "https://data.gov.in",
        attribution: null,
      },
    ]);
  });

  it("preserves null vs zero modalPrice and rejects non-numeric strings as null", async () => {
    const { repository } = makeRepo([
      makeRow({ observed_on: "2026-12-21", modal_price: "0.00" }),
      makeRow({ observed_on: "2026-12-22", modal_price: 0 }),
      makeRow({ observed_on: "2026-12-23", modal_price: null }),
      makeRow({ observed_on: "2026-12-24", modal_price: "  " }),
      makeRow({ observed_on: "2026-12-25", modal_price: "not-a-number" }),
    ]);

    const res = await handlePriceTrendsRequest(
      new Request("https://fn.test/price-trends?crop=paddy"),
      { repository, now: () => FIXED_NOW, allowedOrigins: ALLOWED_ORIGINS },
    );
    const body = await res.json();
    expect(body.points.map((p: { modalPrice: number | null }) => p.modalPrice)).toEqual([
      0,
      0,
      null,
      null,
      null,
    ]);
  });

  it("defaults conservatively to stale when threshold is unset/invalid or timestamps are old/invalid", async () => {
    const { repository } = makeRepo([makeRow()]);
    for (const staleAfterMs of [undefined, 0, -100, 1.5]) {
      const res = await handlePriceTrendsRequest(
        new Request("https://fn.test/price-trends?crop=paddy"),
        {
          repository,
          now: () => FIXED_NOW,
          allowedOrigins: ALLOWED_ORIGINS,
          ...(staleAfterMs !== undefined ? { staleAfterMs } : {}),
        },
      );
      expect((await res.json()).dataStatus).toBe("stale");
    }

    const scenarios: PriceTrendObservationRow[] = [
      makeRow({ observed_on: "2026-12-20", fetched_at: "2026-12-26T05:50:00.000Z" }),
      makeRow({ observed_on: "2026-12-25", fetched_at: "2026-12-20T00:00:00.000Z" }),
      makeRow({ fetched_at: "not-a-timestamp" }),
      makeRow({ observed_on: "2026-02-30" }),
      makeRow({ observed_on: "25-12-2026" }),
    ];

    for (const row of scenarios) {
      const { repository: scenarioRepo } = makeRepo([row]);
      const res = await handlePriceTrendsRequest(
        new Request("https://fn.test/price-trends?crop=paddy"),
        {
          repository: scenarioRepo,
          now: () => FIXED_NOW,
          allowedOrigins: ALLOWED_ORIGINS,
          staleAfterMs: APPROVED_THRESHOLD_48H,
        },
      );
      expect((await res.json()).dataStatus).toBe("stale");
    }
  });

  it("classifies demo-only and mixed demo/real records as demo", async () => {
    const demoOnlyRepo = makeRepo([makeRow({ is_demo: true })]);
    const demoOnlyRes = await handlePriceTrendsRequest(
      new Request("https://fn.test/price-trends?crop=paddy&includeDemo=true"),
      {
        repository: demoOnlyRepo.repository,
        now: () => FIXED_NOW,
        allowedOrigins: ALLOWED_ORIGINS,
        staleAfterMs: APPROVED_THRESHOLD_48H,
      },
    );
    const demoOnlyBody = await demoOnlyRes.json();
    expect(demoOnlyBody.dataStatus).toBe("demo");
    expect(demoOnlyBody.message).toBe("DEMO DATA — NOT LIVE");

    const mixedRepo = makeRepo([
      makeRow({ observed_on: "2026-12-24", is_demo: false }),
      makeRow({ observed_on: "2026-12-25", is_demo: true }),
    ]);
    const mixedRes = await handlePriceTrendsRequest(
      new Request("https://fn.test/price-trends?crop=paddy&includeDemo=true"),
      {
        repository: mixedRepo.repository,
        now: () => FIXED_NOW,
        allowedOrigins: ALLOWED_ORIGINS,
        staleAfterMs: APPROVED_THRESHOLD_48H,
      },
    );
    const mixedBody = await mixedRes.json();
    expect(mixedBody.dataStatus).toBe("demo");
    expect(mixedBody.message).toContain("both real and demo records");
    expect(mixedBody.points[0].isDemo).toBe(false);
    expect(mixedBody.points[1].isDemo).toBe(true);
  });

  it("blocks disallowed origins and handles OPTIONS preflight before database access", async () => {
    const { repository, fetchMock } = makeRepo([makeRow()]);

    const blockedRes = await handlePriceTrendsRequest(
      new Request("https://fn.test/price-trends?crop=paddy", {
        headers: { origin: "http://localhost:3000" },
      }),
      { repository, now: () => FIXED_NOW, allowedOrigins: ALLOWED_ORIGINS },
    );
    expect(blockedRes.status).toBe(403);
    expect(blockedRes.headers.get("vary")).toBe("Origin");
    expect(blockedRes.headers.get("access-control-allow-origin")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();

    const preflightOk = await handlePriceTrendsRequest(
      new Request("https://fn.test/price-trends?crop=paddy", {
        method: "OPTIONS",
        headers: { origin: "https://rythu-mithrudu.example" },
      }),
      { repository, now: () => FIXED_NOW, allowedOrigins: ALLOWED_ORIGINS },
    );
    expect(preflightOk.status).toBe(204);
    expect(preflightOk.headers.get("access-control-allow-origin")).toBe(
      "https://rythu-mithrudu.example",
    );
    expect(fetchMock).not.toHaveBeenCalled();

    const noOriginRes = await handlePriceTrendsRequest(
      new Request("https://fn.test/price-trends?crop=paddy"),
      { repository, now: () => FIXED_NOW, allowedOrigins: ALLOWED_ORIGINS },
    );
    expect(noOriginRes.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects unsupported HTTP methods with 405 and Allow: GET, OPTIONS before DB access", async () => {
    const { repository, fetchMock } = makeRepo([]);
    for (const method of ["POST", "PUT", "DELETE"]) {
      const res = await handlePriceTrendsRequest(
        new Request("https://fn.test/price-trends?crop=paddy", { method }),
        { repository, now: () => FIXED_NOW, allowedOrigins: ALLOWED_ORIGINS },
      );
      expect(res.status).toBe(405);
      expect(res.headers.get("allow")).toBe("GET, OPTIONS");
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sanitizes database errors and missing joined data_sources errors", async () => {
    const nullSourceRepo = makeRepo([makeRow({ data_sources: null })]);
    const nullSourceRes = await handlePriceTrendsRequest(
      new Request("https://fn.test/price-trends?crop=paddy"),
      {
        repository: nullSourceRepo.repository,
        now: () => FIXED_NOW,
        allowedOrigins: ALLOWED_ORIGINS,
      },
    );
    expect(nullSourceRes.status).toBe(500);
    expect(await nullSourceRes.json()).toEqual({
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected server error occurred.",
        retryable: true,
      },
    });

    const failingRepo: PriceTrendRepository = {
      fetchTrendObservations: vi
        .fn()
        .mockRejectedValue(new Error("postgres://user:supersecret@db.internal:5432/app")),
    };
    const errRes = await handlePriceTrendsRequest(
      new Request("https://fn.test/price-trends?crop=paddy"),
      { repository: failingRepo, now: () => FIXED_NOW, allowedOrigins: ALLOWED_ORIGINS },
    );
    expect(errRes.status).toBe(500);
    const errBody = await errRes.json();
    expect(errBody).toEqual({
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected server error occurred.",
        retryable: true,
      },
    });
    expect(JSON.stringify(errBody)).not.toContain("supersecret");
  });

  it("rejects disallowed-origin OPTIONS preflight and HEAD/PATCH methods before DB access", async () => {
    const { repository, fetchMock } = makeRepo([makeRow()]);

    const preflightBlocked = await handlePriceTrendsRequest(
      new Request("https://fn.test/price-trends?crop=paddy", {
        method: "OPTIONS",
        headers: { origin: "https://evil.example" },
      }),
      { repository, now: () => FIXED_NOW, allowedOrigins: ALLOWED_ORIGINS },
    );
    expect(preflightBlocked.status).toBe(403);
    expect(preflightBlocked.headers.get("vary")).toBe("Origin");
    expect(preflightBlocked.headers.get("access-control-allow-origin")).toBeNull();

    for (const method of ["HEAD", "PATCH"]) {
      const res = await handlePriceTrendsRequest(
        new Request("https://fn.test/price-trends?crop=paddy", { method }),
        { repository, now: () => FIXED_NOW, allowedOrigins: ALLOWED_ORIGINS },
      );
      expect(res.status).toBe(405);
      expect(res.headers.get("allow")).toBe("GET, OPTIONS");
    }

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("handles exact freshness threshold boundary, invalid now, and future timestamps conservatively", async () => {
    const threshold = 6 * 60 * 60 * 1000; // 6 hours
    const now = new Date("2026-12-26T06:00:00.000Z");

    // Exact boundary: age === threshold -> live
    const exactRepo = makeRepo([
      makeRow({ observed_on: "2026-12-26", fetched_at: "2026-12-26T00:00:00.000Z" }),
    ]);
    const exactRes = await handlePriceTrendsRequest(
      new Request("https://fn.test/price-trends?crop=paddy"),
      {
        repository: exactRepo.repository,
        now: () => now,
        allowedOrigins: ALLOWED_ORIGINS,
        staleAfterMs: threshold,
      },
    );
    expect((await exactRes.json()).dataStatus).toBe("live");

    // 1 ms past boundary -> stale
    const pastRepo = makeRepo([
      makeRow({ observed_on: "2026-12-26", fetched_at: "2026-12-25T23:59:59.999Z" }),
    ]);
    const pastRes = await handlePriceTrendsRequest(
      new Request("https://fn.test/price-trends?crop=paddy"),
      {
        repository: pastRepo.repository,
        now: () => now,
        allowedOrigins: ALLOWED_ORIGINS,
        staleAfterMs: threshold,
      },
    );
    expect((await pastRes.json()).dataStatus).toBe("stale");

    // Invalid now in shared freshness classifier -> stale
    expect(
      classifyMarketFreshness(
        [
          {
            observedOn: "2026-12-26",
            fetchedAt: "2026-12-26T05:30:00.000Z",
            isDemo: false,
          },
        ],
        new Date("invalid"),
        APPROVED_THRESHOLD_48H,
      ).dataStatus,
    ).toBe("stale");

    // In /price-trends, invalid clock cannot compute UTC date range and returns sanitized 500
    const invalidNowRepo = makeRepo([makeRow({ fetched_at: "2026-12-26T05:30:00.000Z" })]);
    const invalidNowRes = await handlePriceTrendsRequest(
      new Request("https://fn.test/price-trends?crop=paddy"),
      {
        repository: invalidNowRepo.repository,
        now: () => new Date("invalid"),
        allowedOrigins: ALLOWED_ORIGINS,
        staleAfterMs: APPROVED_THRESHOLD_48H,
      },
    );
    expect(invalidNowRes.status).toBe(500);
    expect((await invalidNowRes.json()).error.code).toBe("INTERNAL_ERROR");

    // Future fetched_at within 5-minute skew -> live
    const withinSkewRepo = makeRepo([
      makeRow({
        observed_on: "2026-12-26",
        fetched_at: new Date(now.getTime() + MAX_CLOCK_SKEW_MS).toISOString(),
      }),
    ]);
    const withinSkewRes = await handlePriceTrendsRequest(
      new Request("https://fn.test/price-trends?crop=paddy"),
      {
        repository: withinSkewRepo.repository,
        now: () => now,
        allowedOrigins: ALLOWED_ORIGINS,
        staleAfterMs: APPROVED_THRESHOLD_48H,
      },
    );
    expect((await withinSkewRes.json()).dataStatus).toBe("live");

    // Future fetched_at beyond 5-minute skew -> stale
    const futureFetchedRepo = makeRepo([
      makeRow({
        observed_on: "2026-12-26",
        fetched_at: new Date(now.getTime() + MAX_CLOCK_SKEW_MS + 1).toISOString(),
      }),
    ]);
    const futureFetchedRes = await handlePriceTrendsRequest(
      new Request("https://fn.test/price-trends?crop=paddy"),
      {
        repository: futureFetchedRepo.repository,
        now: () => now,
        allowedOrigins: ALLOWED_ORIGINS,
        staleAfterMs: APPROVED_THRESHOLD_48H,
      },
    );
    expect((await futureFetchedRes.json()).dataStatus).toBe("stale");

    // Future observed_on -> stale
    const futureObservedRepo = makeRepo([
      makeRow({ observed_on: "2026-12-27", fetched_at: "2026-12-26T05:30:00.000Z" }),
    ]);
    const futureObservedRes = await handlePriceTrendsRequest(
      new Request("https://fn.test/price-trends?crop=paddy"),
      {
        repository: futureObservedRepo.repository,
        now: () => now,
        allowedOrigins: ALLOWED_ORIGINS,
        staleAfterMs: APPROVED_THRESHOLD_48H,
      },
    );
    expect((await futureObservedRes.json()).dataStatus).toBe("stale");
  });

  it("normalizes canonical UTC fetchedAt, finds newest fetchedAt on earlier dates, and handles newer demo timestamps", async () => {
    const repo = makeRepo([
      makeRow({
        observed_on: "2026-12-21",
        is_demo: false,
        fetched_at: "2026-12-26T10:00:00+05:30", // 04:30:00Z
      }),
      makeRow({
        observed_on: "2026-12-25",
        is_demo: true,
        fetched_at: "2026-12-26T11:15:00+05:30", // 05:45:00Z (newest, demo)
      }),
    ]);
    const res = await handlePriceTrendsRequest(
      new Request("https://fn.test/price-trends?crop=paddy&includeDemo=true"),
      {
        repository: repo.repository,
        now: () => FIXED_NOW,
        allowedOrigins: ALLOWED_ORIGINS,
        staleAfterMs: APPROVED_THRESHOLD_48H,
      },
    );
    const body = await res.json();
    expect(body.dataStatus).toBe("demo");
    expect(body.message).toContain("both real and demo records");
    expect(body.fetchedAt).toBe("2026-12-26T05:45:00.000Z");

    // Newest fetched_at belongs to earlier observed_on row (non-demo only)
    const earlierNewestRepo = makeRepo([
      makeRow({ observed_on: "2026-12-21", fetched_at: "2026-12-26T11:00:00+05:30" }),
      makeRow({ observed_on: "2026-12-25", fetched_at: "2026-12-25T10:00:00Z" }),
    ]);
    const earlierNewestRes = await handlePriceTrendsRequest(
      new Request("https://fn.test/price-trends?crop=paddy"),
      {
        repository: earlierNewestRepo.repository,
        now: () => FIXED_NOW,
        allowedOrigins: ALLOWED_ORIGINS,
        staleAfterMs: APPROVED_THRESHOLD_48H,
      },
    );
    const earlierBody = await earlierNewestRes.json();
    expect(earlierBody.dataStatus).toBe("live");
    expect(earlierBody.fetchedAt).toBe("2026-12-26T05:30:00.000Z");
  });

  it("discloses truncation when totalCount exceeds returned rows without altering contract or status", async () => {
    const thousandRows = Array.from({ length: MAX_PRICE_TREND_ROWS }, (_, i) =>
      makeRow({ observed_on: "2026-12-25", market: `Market ${i}` }),
    );

    // Exactly 1,000 rows matching totalCount=1000 -> no truncation warning
    const exactRepo: PriceTrendRepository = {
      fetchTrendObservations: vi
        .fn()
        .mockResolvedValue({ rows: thousandRows, totalCount: MAX_PRICE_TREND_ROWS }),
    };
    const exactRes = await handlePriceTrendsRequest(
      new Request("https://fn.test/price-trends?crop=paddy"),
      {
        repository: exactRepo,
        now: () => FIXED_NOW,
        allowedOrigins: ALLOWED_ORIGINS,
        staleAfterMs: APPROVED_THRESHOLD_48H,
      },
    );
    const exactBody = await exactRes.json();
    expect(exactBody.dataStatus).toBe("live");
    expect(exactBody.points).toHaveLength(MAX_PRICE_TREND_ROWS);
    expect(exactBody.message).not.toContain("Results limited");

    // More than 1,000 matching rows -> discloses truncation in message, preserves dataStatus
    const truncatedRepo: PriceTrendRepository = {
      fetchTrendObservations: vi.fn().mockResolvedValue({ rows: thousandRows, totalCount: 1205 }),
    };
    const truncatedRes = await handlePriceTrendsRequest(
      new Request("https://fn.test/price-trends?crop=paddy"),
      {
        repository: truncatedRepo,
        now: () => FIXED_NOW,
        allowedOrigins: ALLOWED_ORIGINS,
        staleAfterMs: APPROVED_THRESHOLD_48H,
      },
    );
    const truncatedBody = await truncatedRes.json();
    expect(truncatedBody.dataStatus).toBe("live");
    expect(truncatedBody.points).toHaveLength(MAX_PRICE_TREND_ROWS);
    expect(truncatedBody.message).toContain(
      "Results limited to 1000 of 1205 matching observations",
    );
    expect(Object.keys(truncatedBody).sort()).toEqual([
      "crop",
      "dataStatus",
      "district",
      "fetchedAt",
      "message",
      "period",
      "points",
      "sources",
      "state",
    ]);
  });
});
