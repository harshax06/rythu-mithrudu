import { describe, expect, it, vi } from "vitest";

import {
  ApiClientError,
  askAssistant,
  buildFunctionUrl,
  getAdvisories,
  getMarketPrices,
  getPriceTrends,
  getWeather,
  isApiConfigured,
  parseApiErrorResponse,
} from "@/services/api";
import type {
  AdvisoriesResponse,
  AssistantResponse,
  CropCode,
  MarketPriceResponse,
  PriceTrendResponse,
  WeatherResponse,
} from "@/types/api";

const TEST_CONFIG = {
  supabaseUrl: "https://example-project.supabase.co/",
  anonKey: "test-anon-key",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("API configuration and URL construction", () => {
  it("reports unconfigured when env vars are missing or invalid", () => {
    expect(isApiConfigured({ supabaseUrl: "", anonKey: "" })).toBe(false);
    expect(isApiConfigured({ supabaseUrl: "not-a-url", anonKey: "key" })).toBe(false);
    expect(isApiConfigured({ supabaseUrl: "ftp://example.com", anonKey: "key" })).toBe(false);
    expect(isApiConfigured(TEST_CONFIG)).toBe(true);
  });

  it("throws CONFIG_MISSING safely when building URL without credentials", () => {
    expect(() =>
      buildFunctionUrl("market-prices", { crop: "paddy" }, { supabaseUrl: "", anonKey: "" }),
    ).toThrowError(ApiClientError);

    try {
      buildFunctionUrl("market-prices", { crop: "paddy" }, { supabaseUrl: "", anonKey: "" });
    } catch (error) {
      expect(error).toBeInstanceOf(ApiClientError);
      expect((error as ApiClientError).code).toBe("CONFIG_MISSING");
      expect((error as ApiClientError).retryable).toBe(false);
    }
  });

  it("constructs Edge Function URLs without double slashes", () => {
    const url = buildFunctionUrl(
      "market-prices",
      { crop: "chilli", district: "Guntur", limit: 30, includeDemo: undefined },
      TEST_CONFIG,
    );
    expect(url).toBe(
      "https://example-project.supabase.co/functions/v1/market-prices?crop=chilli&district=Guntur&limit=30",
    );
  });
});

describe("API request validation and contract endpoints", () => {
  it("rejects unsupported crop codes before fetching", () => {
    const fetchMock = vi.fn<typeof fetch>();
    expect(() =>
      getMarketPrices({ crop: "wheat" as CropCode }, { config: TEST_CONFIG, fetchImpl: fetchMock }),
    ).toThrowError(/crop must be one of: paddy, chilli, tomato/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects invalid limit, days, language, and empty/long assistant questions", () => {
    const fetchMock = vi.fn<typeof fetch>();

    expect(() =>
      getMarketPrices({ crop: "paddy", limit: 101 }, { config: TEST_CONFIG, fetchImpl: fetchMock }),
    ).toThrowError(/limit must be an integer between 1 and 100/);

    expect(() =>
      getPriceTrends(
        { crop: "paddy", days: 14 as 7 },
        { config: TEST_CONFIG, fetchImpl: fetchMock },
      ),
    ).toThrowError(/days must be 7/);

    expect(() =>
      getWeather({ types: [] }, { config: TEST_CONFIG, fetchImpl: fetchMock }),
    ).toThrowError(/types must contain only/);

    expect(() =>
      getAdvisories(
        { crop: "tomato", language: "hi" as "te" },
        { config: TEST_CONFIG, fetchImpl: fetchMock },
      ),
    ).toThrowError(/language must be one of: te, en/);

    expect(() =>
      askAssistant({ question: "   " }, { config: TEST_CONFIG, fetchImpl: fetchMock }),
    ).toThrowError(/question is required/);

    expect(() =>
      askAssistant({ question: "అ".repeat(1001) }, { config: TEST_CONFIG, fetchImpl: fetchMock }),
    ).toThrowError(/at most 1000/);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("calls GET /market-prices with apikey header and parses response", async () => {
    const mockPayload: MarketPriceResponse = {
      dataStatus: "unavailable",
      district: "Guntur",
      state: "Andhra Pradesh",
      crop: "tomato",
      fetchedAt: "2026-12-26T06:00:00Z",
      observations: [],
      sources: [],
      message: "No verified market-price observations are currently available.",
    };
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(mockPayload));

    const result = await getMarketPrices(
      { crop: "tomato", limit: 20 },
      { config: TEST_CONFIG, fetchImpl: fetchMock },
    );

    expect(result).toEqual(mockPayload);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://example-project.supabase.co/functions/v1/market-prices?crop=tomato&district=Guntur&limit=20",
      expect.objectContaining({
        method: "GET",
        headers: expect.objectContaining({
          apikey: "test-anon-key",
          Accept: "application/json",
        }),
      }),
    );
  });

  it("calls GET /price-trends, /weather, and /advisories with contract query params", async () => {
    const trendPayload: PriceTrendResponse = {
      dataStatus: "unavailable",
      district: "Guntur",
      state: "Andhra Pradesh",
      crop: "paddy",
      period: {
        from: "2026-12-20",
        to: "2026-12-26",
        label: "Historical prices — last 7 calendar days",
      },
      fetchedAt: "2026-12-26T06:00:00Z",
      points: [],
      sources: [],
      message: "Only dates with verified observations are included.",
    };
    const weatherPayload: WeatherResponse = {
      dataStatus: "unavailable",
      district: "Guntur",
      state: "Andhra Pradesh",
      fetchedAt: "2026-12-26T06:00:00Z",
      records: [],
      sources: [],
      message: null,
    };
    const advisoryPayload: AdvisoriesResponse = {
      dataStatus: "unavailable",
      district: "Guntur",
      state: "Andhra Pradesh",
      crop: "chilli",
      language: "te",
      fetchedAt: "2026-12-26T06:00:00Z",
      advisories: [],
      sources: [],
      message: null,
    };

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse(trendPayload))
      .mockResolvedValueOnce(jsonResponse(weatherPayload))
      .mockResolvedValueOnce(jsonResponse(advisoryPayload));

    const trend = await getPriceTrends(
      { crop: "paddy" },
      { config: TEST_CONFIG, fetchImpl: fetchMock },
    );
    const weather = await getWeather(
      { types: ["observation", "warning"] },
      { config: TEST_CONFIG, fetchImpl: fetchMock },
    );
    const advisories = await getAdvisories(
      { crop: "chilli", language: "te" },
      { config: TEST_CONFIG, fetchImpl: fetchMock },
    );

    expect(trend.dataStatus).toBe("unavailable");
    expect(weather.dataStatus).toBe("unavailable");
    expect(advisories.dataStatus).toBe("unavailable");
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "https://example-project.supabase.co/functions/v1/price-trends?crop=paddy&district=Guntur&days=7",
    );
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      "https://example-project.supabase.co/functions/v1/weather?district=Guntur&types=observation%2Cwarning",
    );
    expect(fetchMock.mock.calls[2]?.[0]).toBe(
      "https://example-project.supabase.co/functions/v1/advisories?crop=chilli&district=Guntur&language=te",
    );
  });

  it("sends POST /assistant with trimmed question and defaults language to te", async () => {
    const assistantPayload: AssistantResponse = {
      answer: "క్షమించండి, ధృవీకరించిన సమాచారం లేదు.",
      language: "te",
      dataStatus: "unavailable",
      fetchedAt: "2026-12-26T06:00:00Z",
      evidence: [],
      limitations: ["No verified records matched the question."],
    };
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(assistantPayload));

    const result = await askAssistant(
      { question: "  గుంటూరులో మిర్చి ధర?  ", crop: "chilli" },
      { config: TEST_CONFIG, fetchImpl: fetchMock },
    );

    expect(result).toEqual(assistantPayload);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://example-project.supabase.co/functions/v1/assistant",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          question: "గుంటూరులో మిర్చి ధర?",
          language: "te",
          crop: "chilli",
        }),
      }),
    );
  });

  it("parses contract error JSON and falls back cleanly on non-JSON errors", async () => {
    const structuredError = await parseApiErrorResponse(
      jsonResponse(
        {
          error: {
            code: "PROVIDER_UNAVAILABLE",
            message: "Upstream provider timed out",
            retryable: true,
          },
        },
        503,
      ),
    );
    expect(structuredError.code).toBe("PROVIDER_UNAVAILABLE");
    expect(structuredError.retryable).toBe(true);
    expect(structuredError.status).toBe(503);

    const fallbackError = await parseApiErrorResponse(
      new Response("Bad Gateway", { status: 502, headers: { "content-type": "text/plain" } }),
    );
    expect(fallbackError.code).toBe("INTERNAL_ERROR");
    expect(fallbackError.retryable).toBe(true);
    expect(fallbackError.status).toBe(502);
  });
});
