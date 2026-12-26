import { afterEach, describe, expect, it } from "vitest";

import {
  buildCorsHeaders,
  handleCorsPreflight,
  rejectDisallowedOrigin,
} from "../../supabase/functions/_shared/cors.ts";
import { getAllowedOrigins } from "../../supabase/functions/_shared/env.ts";
import { errorFromException, jsonResponse } from "../../supabase/functions/_shared/response.ts";
import {
  ValidationError,
  parseAssistantBody,
  parseBooleanParam,
  parseCropParam,
  parseDaysParam,
  parseDistrictParam,
  parseLanguageParam,
  parseLimitParam,
  parseWeatherTypesParam,
} from "../../supabase/functions/_shared/validation.ts";

function withMockDenoEnv(vars: Record<string, string | undefined>) {
  (globalThis as { Deno?: unknown }).Deno = {
    env: {
      get: (key: string) => vars[key],
    },
  };
}

afterEach(() => {
  delete (globalThis as { Deno?: unknown }).Deno;
});

describe("Edge shared production CORS env handling", () => {
  it("excludes localhost origins in production when ALLOW_LOCAL_DEV_ORIGINS is not true", () => {
    withMockDenoEnv({
      FRONTEND_ORIGIN: "https://rythu-mithrudu.example/, *",
    });
    expect(getAllowedOrigins()).toEqual(["https://rythu-mithrudu.example"]);
  });

  it("includes localhost origins only when ALLOW_LOCAL_DEV_ORIGINS=true", () => {
    withMockDenoEnv({
      FRONTEND_ORIGIN: "https://rythu-mithrudu.example",
      ALLOW_LOCAL_DEV_ORIGINS: "true",
    });
    const origins = getAllowedOrigins();
    expect(origins).toContain("https://rythu-mithrudu.example");
    expect(origins).toContain("http://localhost:3000");
    expect(origins).toContain("http://localhost:5173");
  });

  it("fails closed with an empty allowlist when no env vars are set", () => {
    withMockDenoEnv({});
    expect(getAllowedOrigins()).toEqual([]);
  });
});

describe("Edge shared CORS helpers", () => {
  const allowed = ["https://rythu-mithrudu.example"];

  it("allows configured origin, rejects wildcards/unknown origins, and always sets Vary: Origin", () => {
    const okHeaders = buildCorsHeaders(
      new Request("https://fn.test/market-prices", {
        headers: { origin: "https://rythu-mithrudu.example" },
      }),
      allowed,
    );
    expect(okHeaders["Access-Control-Allow-Origin"]).toBe("https://rythu-mithrudu.example");
    expect(okHeaders["Vary"]).toBe("Origin");

    const blockedHeaders = buildCorsHeaders(
      new Request("https://fn.test/market-prices", {
        headers: { origin: "https://evil.example" },
      }),
      allowed,
    );
    expect(blockedHeaders["Access-Control-Allow-Origin"]).toBeUndefined();
    expect(blockedHeaders["Vary"]).toBe("Origin");

    const wildcardRejected = rejectDisallowedOrigin(
      new Request("https://fn.test/market-prices", {
        headers: { origin: "*" },
      }),
      allowed,
    );
    expect(wildcardRejected?.status).toBe(403);
    expect(wildcardRejected?.headers.get("vary")).toBe("Origin");
  });

  it("allows requests without an Origin header (server-to-server) and blocks disallowed Origin with 403", () => {
    expect(
      rejectDisallowedOrigin(new Request("https://fn.test/market-prices"), allowed),
    ).toBeNull();

    const blocked = rejectDisallowedOrigin(
      new Request("https://fn.test/market-prices", {
        headers: { origin: "http://localhost:3000" },
      }),
      allowed,
    );
    expect(blocked?.status).toBe(403);
    expect(blocked?.headers.get("vary")).toBe("Origin");
    expect(blocked?.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("handles OPTIONS preflight with 204 for allowed origin and 403 for disallowed", () => {
    const allowedRes = handleCorsPreflight(
      new Request("https://fn.test/market-prices", {
        method: "OPTIONS",
        headers: { origin: "https://rythu-mithrudu.example" },
      }),
      allowed,
    );
    expect(allowedRes?.status).toBe(204);
    expect(allowedRes?.headers.get("vary")).toBe("Origin");

    const blockedRes = handleCorsPreflight(
      new Request("https://fn.test/market-prices", {
        method: "OPTIONS",
        headers: { origin: "https://evil.example" },
      }),
      allowed,
    );
    expect(blockedRes?.status).toBe(403);
    expect(blockedRes?.headers.get("vary")).toBe("Origin");
  });
});

describe("Edge shared response helpers", () => {
  it("sets JSON content type, no-store cache control, and X-Content-Type-Options: nosniff", async () => {
    const res = jsonResponse({ ok: true }, { status: 200 });
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await res.json()).toEqual({ ok: true });
  });

  it("sanitizes unknown errors without leaking details or stack traces", async () => {
    const res = errorFromException(new Error("SECRET_DB_PASSWORD_LEAK"));
    expect(res.status).toBe(500);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await res.json()).toEqual({
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected server error occurred.",
        retryable: true,
      },
    });
  });

  it("maps ValidationError to its exact contract error code and status", async () => {
    const res = errorFromException(
      new ValidationError("INVALID_CROP", "crop must be one of: paddy, chilli, tomato", 400),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: {
        code: "INVALID_CROP",
        message: "crop must be one of: paddy, chilli, tomato",
        retryable: false,
      },
    });
  });
});

describe("Edge shared validation helpers", () => {
  it("validates crop, district, language, limit, days, boolean, and weather types", () => {
    expect(parseCropParam("paddy", { required: true })).toBe("paddy");
    expect(parseCropParam("chilli", { required: true })).toBe("chilli");
    expect(parseCropParam("tomato", { required: true })).toBe("tomato");
    expect(() => parseCropParam("", { required: true })).toThrow(ValidationError);
    expect(() => parseCropParam("wheat", { required: true })).toThrow(ValidationError);

    expect(parseDistrictParam(null)).toBe("Guntur");
    expect(parseDistrictParam("Guntur")).toBe("Guntur");
    expect(() => parseDistrictParam("Hyderabad")).toThrow(ValidationError);

    expect(parseLanguageParam(undefined)).toBe("te");
    expect(parseLanguageParam("en")).toBe("en");
    expect(() => parseLanguageParam("hi")).toThrow(ValidationError);

    expect(parseLimitParam(null)).toBe(30);
    expect(parseLimitParam("1")).toBe(1);
    expect(parseLimitParam("100")).toBe(100);
    expect(() => parseLimitParam("0")).toThrow(ValidationError);
    expect(() => parseLimitParam("101")).toThrow(ValidationError);
    expect(() => parseLimitParam("abc")).toThrow(ValidationError);

    expect(parseDaysParam(null)).toBe(7);
    expect(() => parseDaysParam("14")).toThrow(ValidationError);

    expect(parseBooleanParam(null, false)).toBe(false);
    expect(parseBooleanParam("true", false)).toBe(true);
    expect(parseBooleanParam("false", true)).toBe(false);
    expect(() => parseBooleanParam("yes", false)).toThrow(ValidationError);

    expect(parseWeatherTypesParam(null)).toEqual(["observation", "forecast", "warning"]);
    expect(parseWeatherTypesParam("warning,observation,warning")).toEqual([
      "warning",
      "observation",
    ]);
    expect(() => parseWeatherTypesParam("radar")).toThrow(ValidationError);
  });

  it("validates assistant request body", () => {
    expect(parseAssistantBody({ question: "  మిర్చి ధర?  ", crop: "chilli" })).toEqual({
      question: "మిర్చి ధర?",
      language: "te",
      crop: "chilli",
    });
    expect(() => parseAssistantBody(null)).toThrow(ValidationError);
    expect(() => parseAssistantBody({ question: "   " })).toThrow(ValidationError);
    expect(() => parseAssistantBody({ question: "అ".repeat(1001) })).toThrow(ValidationError);
  });
});
