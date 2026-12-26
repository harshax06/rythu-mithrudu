/**
 * Pure request validation helpers aligned with API_CONTRACT.md.
 * Compatible with both Deno 2 Edge Functions and Vitest.
 */

import {
  ALLOWED_CROPS,
  ALLOWED_LANGUAGES,
  ALLOWED_WEATHER_TYPES,
  DEFAULT_MARKET_LIMIT,
  MAX_MARKET_LIMIT,
  MAX_QUESTION_LENGTH,
  SUPPORTED_DISTRICT,
  type AssistantRequest,
  type CropCode,
  type LanguageCode,
  type WeatherRecordType,
} from "./types.ts";

export class ValidationError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = "ValidationError";
    this.code = code;
    this.status = status;
  }
}

export function parseCropParam(
  value: string | null | undefined,
  options: { required: true },
): CropCode;
export function parseCropParam(
  value: string | null | undefined,
  options?: { required?: false },
): CropCode | undefined;
export function parseCropParam(
  value: string | null | undefined,
  options: { required?: boolean } = {},
): CropCode | undefined {
  const normalized = value?.trim() ?? "";
  if (!normalized) {
    if (options.required) {
      throw new ValidationError("INVALID_CROP", "crop must be one of: paddy, chilli, tomato");
    }
    return undefined;
  }

  if (!ALLOWED_CROPS.includes(normalized as CropCode)) {
    throw new ValidationError("INVALID_CROP", "crop must be one of: paddy, chilli, tomato");
  }

  return normalized as CropCode;
}

export function parseDistrictParam(value: string | null | undefined): typeof SUPPORTED_DISTRICT {
  const normalized = value?.trim() ?? "";
  if (!normalized) return SUPPORTED_DISTRICT;
  if (normalized !== SUPPORTED_DISTRICT) {
    throw new ValidationError("INVALID_PARAMETER", `district must be ${SUPPORTED_DISTRICT}`);
  }
  return SUPPORTED_DISTRICT;
}

export function parseLanguageParam(value: string | null | undefined): LanguageCode {
  const normalized = value?.trim() ?? "";
  if (!normalized) return "te";
  if (!ALLOWED_LANGUAGES.includes(normalized as LanguageCode)) {
    throw new ValidationError("INVALID_PARAMETER", "language must be one of: te, en");
  }
  return normalized as LanguageCode;
}

export function parseLimitParam(value: string | null | undefined): number {
  const normalized = value?.trim() ?? "";
  if (!normalized) return DEFAULT_MARKET_LIMIT;
  if (!/^\d+$/.test(normalized)) {
    throw new ValidationError(
      "INVALID_PARAMETER",
      `limit must be an integer between 1 and ${MAX_MARKET_LIMIT}`,
    );
  }
  const parsed = Number.parseInt(normalized, 10);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > MAX_MARKET_LIMIT) {
    throw new ValidationError(
      "INVALID_PARAMETER",
      `limit must be an integer between 1 and ${MAX_MARKET_LIMIT}`,
    );
  }
  return parsed;
}

export function parseDaysParam(value: string | null | undefined): 7 {
  const normalized = value?.trim() ?? "";
  if (!normalized) return 7;
  if (normalized !== "7") {
    throw new ValidationError("INVALID_PARAMETER", "days must be 7");
  }
  return 7;
}

export function parseBooleanParam(value: string | null | undefined, defaultValue = false): boolean {
  const normalized = value?.trim().toLowerCase() ?? "";
  if (!normalized) return defaultValue;
  if (normalized === "true") return true;
  if (normalized === "false") return false;
  throw new ValidationError("INVALID_PARAMETER", "boolean parameter must be true or false");
}

export function parseWeatherTypesParam(value: string | null | undefined): WeatherRecordType[] {
  const normalized = value?.trim() ?? "";
  if (!normalized) return [...ALLOWED_WEATHER_TYPES];

  const parts = normalized
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  if (
    parts.length === 0 ||
    parts.some((item) => !ALLOWED_WEATHER_TYPES.includes(item as WeatherRecordType))
  ) {
    throw new ValidationError(
      "INVALID_PARAMETER",
      "types must contain only: observation, forecast, warning",
    );
  }

  return Array.from(new Set(parts)) as WeatherRecordType[];
}

export function parseAssistantBody(rawBody: unknown): AssistantRequest {
  if (typeof rawBody !== "object" || rawBody === null || Array.isArray(rawBody)) {
    throw new ValidationError("INVALID_REQUEST", "Request body must be a JSON object");
  }

  const record = rawBody as Record<string, unknown>;
  const rawQuestion = record["question"];
  if (typeof rawQuestion !== "string") {
    throw new ValidationError("INVALID_REQUEST", "question is required and must be a string");
  }

  const question = rawQuestion.trim();
  if (!question) {
    throw new ValidationError("INVALID_REQUEST", "question is required");
  }
  if (question.length > MAX_QUESTION_LENGTH) {
    throw new ValidationError(
      "QUESTION_TOO_LONG",
      `question must be at most ${MAX_QUESTION_LENGTH} characters`,
    );
  }

  const rawLanguage = record["language"];
  if (rawLanguage !== undefined && typeof rawLanguage !== "string") {
    throw new ValidationError("INVALID_PARAMETER", "language must be one of: te, en");
  }
  const language = parseLanguageParam(rawLanguage);

  const rawCrop = record["crop"];
  if (rawCrop !== undefined && rawCrop !== null && typeof rawCrop !== "string") {
    throw new ValidationError("INVALID_CROP", "crop must be one of: paddy, chilli, tomato");
  }
  const crop = rawCrop ? parseCropParam(rawCrop, { required: false }) : undefined;

  return {
    question,
    language,
    ...(crop ? { crop } : {}),
  };
}
