/**
 * Shared Supabase Edge Function client aligned with API_CONTRACT.md.
 *
 * Security rules:
 * - Only public VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are read here.
 * - Never place service-role or provider API keys in frontend code.
 * - Never query Supabase PostgreSQL tables directly from the browser.
 */

import type {
  AdvisoriesParams,
  AdvisoriesResponse,
  ApiError,
  ApiErrorResponse,
  AssistantRequest,
  AssistantResponse,
  CropCode,
  LanguageCode,
  MarketPriceResponse,
  MarketPricesParams,
  PriceTrendResponse,
  PriceTrendsParams,
  WeatherParams,
  WeatherRecordType,
  WeatherResponse,
} from "@/types/api";

const ALLOWED_CROPS: readonly CropCode[] = ["paddy", "chilli", "tomato"];
const ALLOWED_LANGUAGES: readonly LanguageCode[] = ["te", "en"];
const ALLOWED_WEATHER_TYPES: readonly WeatherRecordType[] = ["observation", "forecast", "warning"];
const MAX_QUESTION_LENGTH = 1000;
const SUPPORTED_DISTRICT = "Guntur";

export type ApiEndpoint = "market-prices" | "price-trends" | "weather" | "advisories" | "assistant";

export interface SupabaseFunctionsConfig {
  supabaseUrl: string;
  anonKey: string;
}

export interface ApiRequestOptions {
  signal?: AbortSignal;
  config?: Partial<SupabaseFunctionsConfig>;
  fetchImpl?: typeof fetch;
}

export class ApiClientError extends Error {
  readonly code: string;
  readonly retryable: boolean;
  readonly status: number | null;

  constructor(error: ApiError, status: number | null = null) {
    super(error.message);
    this.name = "ApiClientError";
    this.code = error.code;
    this.retryable = error.retryable;
    this.status = status;
  }

  toApiError(): ApiError {
    return {
      code: this.code,
      message: this.message,
      retryable: this.retryable,
    };
  }
}

function readEnvConfig(override?: Partial<SupabaseFunctionsConfig>): SupabaseFunctionsConfig {
  const env = import.meta.env as Record<string, string | undefined>;
  const rawUrl = override?.supabaseUrl ?? env["VITE_SUPABASE_URL"] ?? "";
  const rawKey = override?.anonKey ?? env["VITE_SUPABASE_ANON_KEY"] ?? "";
  return {
    supabaseUrl: rawUrl.trim(),
    anonKey: rawKey.trim(),
  };
}

export function isApiConfigured(override?: Partial<SupabaseFunctionsConfig>): boolean {
  const { supabaseUrl, anonKey } = readEnvConfig(override);
  if (!supabaseUrl || !anonKey) return false;
  try {
    const parsed = new URL(supabaseUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function requireConfig(override?: Partial<SupabaseFunctionsConfig>): SupabaseFunctionsConfig {
  const config = readEnvConfig(override);
  if (!config.supabaseUrl || !config.anonKey) {
    throw new ApiClientError({
      code: "CONFIG_MISSING",
      message:
        "Backend configuration is missing. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.",
      retryable: false,
    });
  }
  try {
    const parsed = new URL(config.supabaseUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error("Unsupported protocol");
    }
  } catch {
    throw new ApiClientError({
      code: "CONFIG_MISSING",
      message: "VITE_SUPABASE_URL must be a valid http or https URL.",
      retryable: false,
    });
  }
  return config;
}

export function buildFunctionUrl(
  endpoint: ApiEndpoint,
  params?: Record<string, string | number | boolean | undefined>,
  override?: Partial<SupabaseFunctionsConfig>,
): string {
  const { supabaseUrl } = requireConfig(override);
  const baseUrl = supabaseUrl.replace(/\/+$/, "");
  const url = new URL(`${baseUrl}/functions/v1/${endpoint}`);

  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) {
        url.searchParams.set(key, String(value));
      }
    }
  }

  return url.toString();
}

function assertValidCrop(crop: string): asserts crop is CropCode {
  if (!ALLOWED_CROPS.includes(crop as CropCode)) {
    throw new ApiClientError({
      code: "INVALID_CROP",
      message: "crop must be one of: paddy, chilli, tomato",
      retryable: false,
    });
  }
}

function assertValidDistrict(district: string | undefined): void {
  if (district !== undefined && district !== SUPPORTED_DISTRICT) {
    throw new ApiClientError({
      code: "INVALID_PARAMETER",
      message: `district must be ${SUPPORTED_DISTRICT}`,
      retryable: false,
    });
  }
}

function assertValidLanguage(language: string | undefined): void {
  if (language !== undefined && !ALLOWED_LANGUAGES.includes(language as LanguageCode)) {
    throw new ApiClientError({
      code: "INVALID_PARAMETER",
      message: "language must be one of: te, en",
      retryable: false,
    });
  }
}

function isApiErrorBody(value: unknown): value is ApiErrorResponse {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  const err = candidate["error"];
  if (typeof err !== "object" || err === null) return false;
  const errObj = err as Record<string, unknown>;
  return (
    typeof errObj["code"] === "string" &&
    typeof errObj["message"] === "string" &&
    typeof errObj["retryable"] === "boolean"
  );
}

export async function parseApiErrorResponse(response: Response): Promise<ApiClientError> {
  const fallback: ApiError = {
    code: response.status >= 500 ? "INTERNAL_ERROR" : "HTTP_ERROR",
    message: `Request failed with status ${response.status}.`,
    retryable: response.status >= 500 || response.status === 429,
  };

  try {
    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const payload: unknown = await response.json();
      if (isApiErrorBody(payload)) {
        return new ApiClientError(payload.error, response.status);
      }
    }
  } catch {
    // Keep fallback error when response body cannot be parsed.
  }

  return new ApiClientError(fallback, response.status);
}

async function requestEdgeFunction<T>(
  endpoint: ApiEndpoint,
  init: {
    method: "GET" | "POST";
    query?: Record<string, string | number | boolean | undefined>;
    body?: unknown;
  },
  options?: ApiRequestOptions,
): Promise<T> {
  const config = requireConfig(options?.config);
  const url = buildFunctionUrl(endpoint, init.query, config);
  const fetchFn = options?.fetchImpl ?? fetch;

  const headers: Record<string, string> = {
    apikey: config.anonKey,
    Accept: "application/json",
  };
  if (init.method === "POST") {
    headers["Content-Type"] = "application/json";
  }

  let response: Response;
  try {
    const requestInit: RequestInit = {
      method: init.method,
      headers,
    };
    if (init.body !== undefined) {
      requestInit.body = JSON.stringify(init.body);
    }
    if (options?.signal !== undefined) {
      requestInit.signal = options.signal;
    }
    response = await fetchFn(url, requestInit);
  } catch (error) {
    const message =
      error instanceof Error && error.message
        ? error.message
        : "Network request failed while reaching the backend.";
    throw new ApiClientError({
      code: "NETWORK_ERROR",
      message,
      retryable: true,
    });
  }

  if (!response.ok) {
    throw await parseApiErrorResponse(response);
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiClientError(
      {
        code: "INTERNAL_ERROR",
        message: "Received an invalid JSON response from the backend.",
        retryable: false,
      },
      response.status,
    );
  }
}

export function getMarketPrices(
  params: MarketPricesParams,
  options?: ApiRequestOptions,
): Promise<MarketPriceResponse> {
  assertValidCrop(params.crop);
  assertValidDistrict(params.district);

  if (
    params.limit !== undefined &&
    (!Number.isInteger(params.limit) || params.limit < 1 || params.limit > 100)
  ) {
    throw new ApiClientError({
      code: "INVALID_PARAMETER",
      message: "limit must be an integer between 1 and 100",
      retryable: false,
    });
  }

  return requestEdgeFunction<MarketPriceResponse>(
    "market-prices",
    {
      method: "GET",
      query: {
        crop: params.crop,
        district: params.district ?? SUPPORTED_DISTRICT,
        limit: params.limit,
        includeDemo: params.includeDemo,
      },
    },
    options,
  );
}

export function getPriceTrends(
  params: PriceTrendsParams,
  options?: ApiRequestOptions,
): Promise<PriceTrendResponse> {
  assertValidCrop(params.crop);
  assertValidDistrict(params.district);

  if (params.days !== undefined && params.days !== 7) {
    throw new ApiClientError({
      code: "INVALID_PARAMETER",
      message: "days must be 7 for the MVP",
      retryable: false,
    });
  }

  return requestEdgeFunction<PriceTrendResponse>(
    "price-trends",
    {
      method: "GET",
      query: {
        crop: params.crop,
        district: params.district ?? SUPPORTED_DISTRICT,
        days: params.days ?? 7,
        includeDemo: params.includeDemo,
      },
    },
    options,
  );
}

export function getWeather(
  params: WeatherParams = {},
  options?: ApiRequestOptions,
): Promise<WeatherResponse> {
  assertValidDistrict(params.district);

  let typesParam: string | undefined;
  if (params.types !== undefined) {
    if (
      params.types.length === 0 ||
      params.types.some((type) => !ALLOWED_WEATHER_TYPES.includes(type))
    ) {
      throw new ApiClientError({
        code: "INVALID_PARAMETER",
        message: "types must contain only: observation, forecast, warning",
        retryable: false,
      });
    }
    typesParam = params.types.join(",");
  }

  return requestEdgeFunction<WeatherResponse>(
    "weather",
    {
      method: "GET",
      query: {
        district: params.district ?? SUPPORTED_DISTRICT,
        types: typesParam,
      },
    },
    options,
  );
}

export function getAdvisories(
  params: AdvisoriesParams,
  options?: ApiRequestOptions,
): Promise<AdvisoriesResponse> {
  assertValidCrop(params.crop);
  assertValidDistrict(params.district);
  assertValidLanguage(params.language);

  return requestEdgeFunction<AdvisoriesResponse>(
    "advisories",
    {
      method: "GET",
      query: {
        crop: params.crop,
        district: params.district ?? SUPPORTED_DISTRICT,
        language: params.language ?? "te",
        includeExpired: params.includeExpired,
      },
    },
    options,
  );
}

export function askAssistant(
  request: AssistantRequest,
  options?: ApiRequestOptions,
): Promise<AssistantResponse> {
  const trimmedQuestion = request.question.trim();
  if (!trimmedQuestion) {
    throw new ApiClientError({
      code: "INVALID_REQUEST",
      message: "question is required",
      retryable: false,
    });
  }
  if (trimmedQuestion.length > MAX_QUESTION_LENGTH) {
    throw new ApiClientError({
      code: "QUESTION_TOO_LONG",
      message: `question must be at most ${MAX_QUESTION_LENGTH} characters`,
      retryable: false,
    });
  }

  assertValidLanguage(request.language);
  if (request.crop !== undefined) {
    assertValidCrop(request.crop);
  }

  const body: AssistantRequest = {
    question: trimmedQuestion,
    language: request.language ?? "te",
  };
  if (request.crop !== undefined) {
    body.crop = request.crop;
  }

  return requestEdgeFunction<AssistantResponse>(
    "assistant",
    {
      method: "POST",
      body,
    },
    options,
  );
}
