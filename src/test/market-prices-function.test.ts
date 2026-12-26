import { describe, expect, it, vi } from "vitest";

import {
  handleMarketPricesRequest,
  parseStaleAfterMs,
  type MarketPriceObservationRow,
  type MarketPriceRepository,
} from "../../supabase/functions/market-prices/handler.ts";

const FIXED_NOW = new Date("2026-12-26T06:00:00.000Z");
const APPROVED_THRESHOLD_48H = 48 * 60 * 60 * 1000;
const ALLOWED_ORIGINS = ["https://rythu-mithrudu.example"];

function makeRow(overrides: Partial<MarketPriceObservationRow> = {}): MarketPriceObservationRow {
  return {
    id: "row-1",
    crop: "paddy",
    state: "Andhra Pradesh",
    district: "Guntur",
    market: "Sample Market",
    commodity: "Paddy",
    variety: null,
    grade: null,
    observed_on: "2026-12-25",
    min_price: "2100.00",
    modal_price: "2250.00",
    max_price: null,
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

function makeRepo(rows: MarketPriceObservationRow[]): {
  repository: MarketPriceRepository;
  fetchMock: ReturnType<typeof vi.fn>;
} {
  const fetchMock = vi.fn().mockResolvedValue(rows);
  return {
    repository: { fetchObservations: fetchMock },
    fetchMock,
  };
}

describe("parseStaleAfterMs", () => {
  it("accepts strictly positive integers and rejects unset/zero/negative/float/non-numeric", () => {
    expect(parseStaleAfterMs(undefined)).toBeUndefined();
    expect(parseStaleAfterMs("")).toBeUndefined();
    expect(parseStaleAfterMs("0")).toBeUndefined();
    expect(parseStaleAfterMs("-100")).toBeUndefined();
    expect(parseStaleAfterMs("1.5")).toBeUndefined();
    expect(parseStaleAfterMs("24h")).toBeUndefined();
    expect(parseStaleAfterMs("3600000")).toBe(3600000);
  });
});

describe("GET /market-prices Edge Function handler", () => {
  it("supports each canonical crop and returns exact API_CONTRACT shape with newest record fetchedAt", async () => {
    for (const crop of ["paddy", "chilli", "tomato"] as const) {
      const { repository, fetchMock } = makeRepo([makeRow({ crop })]);
      const res = await handleMarketPricesRequest(
        new Request(`https://fn.test/market-prices?crop=${crop}`, {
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
        limit: 30,
        includeDemo: false,
      });

      const body = await res.json();
      expect(body).toEqual({
        dataStatus: "live",
        district: "Guntur",
        state: "Andhra Pradesh",
        crop,
        fetchedAt: "2026-12-26T05:30:00.000Z",
        observations: [
          {
            id: "row-1",
            market: "Sample Market",
            commodity: "Paddy",
            variety: null,
            grade: null,
            observedOn: "2026-12-25",
            minPrice: 2100,
            modalPrice: 2250,
            maxPrice: null,
            currency: "INR",
            unit: "Quintal",
            sourceId: "agmarknet",
            sourceName: "AGMARKNET",
            sourceUrl: "https://agmarknet.gov.in",
            fetchedAt: "2026-12-26T05:30:00.000Z",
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
        message: null,
      });
    }
  });

  it("blocks disallowed Origin on GET with 403 before querying the database", async () => {
    const { repository, fetchMock } = makeRepo([makeRow()]);
    const res = await handleMarketPricesRequest(
      new Request("https://fn.test/market-prices?crop=paddy", {
        headers: { origin: "http://localhost:3000" },
      }),
      { repository, now: () => FIXED_NOW, allowedOrigins: ALLOWED_ORIGINS },
    );

    expect(res.status).toBe(403);
    expect(res.headers.get("vary")).toBe("Origin");
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("allows server-to-server GET requests without an Origin header", async () => {
    const { repository } = makeRepo([makeRow()]);
    const res = await handleMarketPricesRequest(
      new Request("https://fn.test/market-prices?crop=paddy"),
      { repository, now: () => FIXED_NOW, allowedOrigins: ALLOWED_ORIGINS },
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("vary")).toBe("Origin");
  });

  it("conservatively defaults to stale when freshness threshold is unset or invalid", async () => {
    const { repository } = makeRepo([makeRow()]);

    for (const staleAfterMs of [undefined, 0, -500, 1.5]) {
      const res = await handleMarketPricesRequest(
        new Request("https://fn.test/market-prices?crop=paddy"),
        {
          repository,
          now: () => FIXED_NOW,
          allowedOrigins: ALLOWED_ORIGINS,
          ...(staleAfterMs !== undefined ? { staleAfterMs } : {}),
        },
      );
      const body = await res.json();
      expect(body.dataStatus).toBe("stale");
      expect(body.fetchedAt).toBe("2026-12-26T05:30:00.000Z");
    }
  });

  it("evaluates both observed_on and fetched_at against threshold and fails invalid timestamps to stale", async () => {
    // Fresh fetched_at, but old observed_on -> stale
    const oldObservedRepo = makeRepo([
      makeRow({
        observed_on: "2026-12-10",
        fetched_at: "2026-12-26T05:50:00.000Z",
      }),
    ]);
    const oldObservedRes = await handleMarketPricesRequest(
      new Request("https://fn.test/market-prices?crop=paddy"),
      {
        repository: oldObservedRepo.repository,
        now: () => FIXED_NOW,
        allowedOrigins: ALLOWED_ORIGINS,
        staleAfterMs: APPROVED_THRESHOLD_48H,
      },
    );
    expect((await oldObservedRes.json()).dataStatus).toBe("stale");

    // Recent observed_on, but old fetched_at -> stale
    const oldFetchedRepo = makeRepo([
      makeRow({
        observed_on: "2026-12-25",
        fetched_at: "2026-12-20T00:00:00.000Z",
      }),
    ]);
    const oldFetchedRes = await handleMarketPricesRequest(
      new Request("https://fn.test/market-prices?crop=paddy"),
      {
        repository: oldFetchedRepo.repository,
        now: () => FIXED_NOW,
        allowedOrigins: ALLOWED_ORIGINS,
        staleAfterMs: APPROVED_THRESHOLD_48H,
      },
    );
    expect((await oldFetchedRes.json()).dataStatus).toBe("stale");

    // Invalid fetched_at -> stale
    const badFetchedRepo = makeRepo([makeRow({ fetched_at: "not-a-timestamp" })]);
    const badFetchedRes = await handleMarketPricesRequest(
      new Request("https://fn.test/market-prices?crop=paddy"),
      {
        repository: badFetchedRepo.repository,
        now: () => FIXED_NOW,
        allowedOrigins: ALLOWED_ORIGINS,
        staleAfterMs: APPROVED_THRESHOLD_48H,
      },
    );
    expect((await badFetchedRes.json()).dataStatus).toBe("stale");

    // Invalid observed_on -> stale
    const badObservedRepo = makeRepo([makeRow({ observed_on: "25-12-2026" })]);
    const badObservedRes = await handleMarketPricesRequest(
      new Request("https://fn.test/market-prices?crop=paddy"),
      {
        repository: badObservedRepo.repository,
        now: () => FIXED_NOW,
        allowedOrigins: ALLOWED_ORIGINS,
        staleAfterMs: APPROVED_THRESHOLD_48H,
      },
    );
    expect((await badObservedRes.json()).dataStatus).toBe("stale");
  });

  it("uses newest underlying observation fetched_at for top-level fetchedAt", async () => {
    const { repository } = makeRepo([
      makeRow({ id: "older", fetched_at: "2026-12-25T02:00:00.000Z" }),
      makeRow({ id: "newer", fetched_at: "2026-12-25T18:45:00.000Z" }),
    ]);

    const res = await handleMarketPricesRequest(
      new Request("https://fn.test/market-prices?crop=paddy"),
      { repository, now: () => FIXED_NOW, allowedOrigins: ALLOWED_ORIGINS },
    );
    const body = await res.json();
    expect(body.fetchedAt).toBe("2026-12-25T18:45:00.000Z");
  });

  it("classifies mixed demo and real records as demo with explicit warning", async () => {
    const { repository } = makeRepo([
      makeRow({ id: "real-1", is_demo: false }),
      makeRow({ id: "demo-1", is_demo: true }),
    ]);

    const res = await handleMarketPricesRequest(
      new Request("https://fn.test/market-prices?crop=paddy&includeDemo=true"),
      {
        repository,
        now: () => FIXED_NOW,
        allowedOrigins: ALLOWED_ORIGINS,
        staleAfterMs: APPROVED_THRESHOLD_48H,
      },
    );
    const body = await res.json();
    expect(body.dataStatus).toBe("demo");
    expect(body.message).toContain("both real and demo records");
    expect(body.observations[0].isDemo).toBe(false);
    expect(body.observations[1].isDemo).toBe(true);
  });

  it("handles numeric edge cases without turning 0 into null or fabricating missing values", async () => {
    const { repository } = makeRepo([
      makeRow({
        min_price: "0.00",
        modal_price: "not-a-number",
        max_price: "  ",
      }),
    ]);

    const res = await handleMarketPricesRequest(
      new Request("https://fn.test/market-prices?crop=paddy"),
      { repository, now: () => FIXED_NOW, allowedOrigins: ALLOWED_ORIGINS },
    );
    const body = await res.json();
    expect(body.observations[0].minPrice).toBe(0);
    expect(body.observations[0].modalPrice).toBeNull();
    expect(body.observations[0].maxPrice).toBeNull();
  });

  it("supports single-element data_sources array and sanitizes error when data_sources is null", async () => {
    const arrayJoinRepo = makeRepo([
      makeRow({
        data_sources: [
          {
            code: "data_gov_in",
            name: "data.gov.in",
            base_url: "https://data.gov.in",
            attribution_text: "Open Gov Data",
          },
        ],
      }),
    ]);
    const okRes = await handleMarketPricesRequest(
      new Request("https://fn.test/market-prices?crop=paddy"),
      {
        repository: arrayJoinRepo.repository,
        now: () => FIXED_NOW,
        allowedOrigins: ALLOWED_ORIGINS,
      },
    );
    expect(okRes.status).toBe(200);
    expect((await okRes.json()).sources[0].sourceId).toBe("data_gov_in");

    const nullSourceRepo = makeRepo([makeRow({ data_sources: null })]);
    const errRes = await handleMarketPricesRequest(
      new Request("https://fn.test/market-prices?crop=paddy"),
      {
        repository: nullSourceRepo.repository,
        now: () => FIXED_NOW,
        allowedOrigins: ALLOWED_ORIGINS,
      },
    );
    expect(errRes.status).toBe(500);
    expect(await errRes.json()).toEqual({
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected server error occurred.",
        retryable: true,
      },
    });
  });

  it("rejects missing crop, invalid crop, invalid district/limit, and handles empty DB and DB errors", async () => {
    const { repository, fetchMock } = makeRepo([]);

    for (const query of ["", "?crop=wheat", "?crop="]) {
      const res = await handleMarketPricesRequest(
        new Request(`https://fn.test/market-prices${query}`),
        { repository, now: () => FIXED_NOW, allowedOrigins: ALLOWED_ORIGINS },
      );
      expect(res.status).toBe(400);
      expect((await res.json()).error.code).toBe("INVALID_CROP");
    }

    for (const url of [
      "https://fn.test/market-prices?crop=paddy&district=Vijayawada",
      "https://fn.test/market-prices?crop=paddy&limit=0",
      "https://fn.test/market-prices?crop=paddy&limit=101",
      "https://fn.test/market-prices?crop=paddy&limit=abc",
      "https://fn.test/market-prices?crop=paddy&limit=10.5",
      "https://fn.test/market-prices?crop=paddy&includeDemo=yes",
    ]) {
      const res = await handleMarketPricesRequest(new Request(url), {
        repository,
        now: () => FIXED_NOW,
        allowedOrigins: ALLOWED_ORIGINS,
      });
      expect(res.status).toBe(400);
      expect((await res.json()).error.code).toBe("INVALID_PARAMETER");
    }
    expect(fetchMock).not.toHaveBeenCalled();

    const emptyRes = await handleMarketPricesRequest(
      new Request("https://fn.test/market-prices?crop=tomato"),
      { repository, now: () => FIXED_NOW, allowedOrigins: ALLOWED_ORIGINS },
    );
    expect(emptyRes.status).toBe(200);
    expect(await emptyRes.json()).toEqual({
      dataStatus: "unavailable",
      district: "Guntur",
      state: "Andhra Pradesh",
      crop: "tomato",
      fetchedAt: "2026-12-26T06:00:00.000Z",
      observations: [],
      sources: [],
      message: "No verified market-price observations are currently available.",
    });

    const failingRepo: MarketPriceRepository = {
      fetchObservations: vi.fn().mockRejectedValue(new Error("postgres://secret password=abc")),
    };
    const errRes = await handleMarketPricesRequest(
      new Request("https://fn.test/market-prices?crop=paddy"),
      { repository: failingRepo, now: () => FIXED_NOW, allowedOrigins: ALLOWED_ORIGINS },
    );
    expect(errRes.status).toBe(500);
    expect((await errRes.json()).error.code).toBe("INTERNAL_ERROR");
  });

  it("rejects non-GET methods with 405 and Allow: GET, OPTIONS header", async () => {
    const { repository, fetchMock } = makeRepo([]);
    const res = await handleMarketPricesRequest(
      new Request("https://fn.test/market-prices?crop=paddy", { method: "POST" }),
      { repository, now: () => FIXED_NOW, allowedOrigins: ALLOWED_ORIGINS },
    );
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("GET, OPTIONS");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("handles impossible calendar dates, disallowed OPTIONS preflight, canonical fetchedAt, and future timestamps", async () => {
    const { repository, fetchMock } = makeRepo([makeRow({ observed_on: "2026-02-30" })]);

    const preflightBlocked = await handleMarketPricesRequest(
      new Request("https://fn.test/market-prices?crop=paddy", {
        method: "OPTIONS",
        headers: { origin: "https://evil.example" },
      }),
      { repository, now: () => FIXED_NOW, allowedOrigins: ALLOWED_ORIGINS },
    );
    expect(preflightBlocked.status).toBe(403);
    expect(preflightBlocked.headers.get("vary")).toBe("Origin");
    expect(fetchMock).not.toHaveBeenCalled();

    const impossibleDateRes = await handleMarketPricesRequest(
      new Request("https://fn.test/market-prices?crop=paddy"),
      {
        repository,
        now: () => FIXED_NOW,
        allowedOrigins: ALLOWED_ORIGINS,
        staleAfterMs: APPROVED_THRESHOLD_48H,
      },
    );
    expect((await impossibleDateRes.json()).dataStatus).toBe("stale");

    const offsetRepo = makeRepo([makeRow({ fetched_at: "2026-12-26T11:00:00+05:30" })]);
    const offsetRes = await handleMarketPricesRequest(
      new Request("https://fn.test/market-prices?crop=paddy"),
      {
        repository: offsetRepo.repository,
        now: () => FIXED_NOW,
        allowedOrigins: ALLOWED_ORIGINS,
        staleAfterMs: APPROVED_THRESHOLD_48H,
      },
    );
    const offsetBody = await offsetRes.json();
    expect(offsetBody.dataStatus).toBe("live");
    expect(offsetBody.fetchedAt).toBe("2026-12-26T05:30:00.000Z");

    const futureRepo = makeRepo([makeRow({ fetched_at: "2026-12-26T06:10:00.000Z" })]);
    const futureRes = await handleMarketPricesRequest(
      new Request("https://fn.test/market-prices?crop=paddy"),
      {
        repository: futureRepo.repository,
        now: () => FIXED_NOW,
        allowedOrigins: ALLOWED_ORIGINS,
        staleAfterMs: APPROVED_THRESHOLD_48H,
      },
    );
    expect((await futureRes.json()).dataStatus).toBe("stale");

    const invalidNowRepo = makeRepo([makeRow({ fetched_at: "2026-12-26T05:30:00.000Z" })]);
    const invalidNowRes = await handleMarketPricesRequest(
      new Request("https://fn.test/market-prices?crop=paddy"),
      {
        repository: invalidNowRepo.repository,
        now: () => new Date("invalid"),
        allowedOrigins: ALLOWED_ORIGINS,
        staleAfterMs: APPROVED_THRESHOLD_48H,
      },
    );
    expect((await invalidNowRes.json()).dataStatus).toBe("stale");
  });
});
