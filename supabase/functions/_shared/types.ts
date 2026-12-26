/**
 * Shared API contract types for Supabase Edge Functions (Deno 2).
 * Source of truth: API_CONTRACT.md
 */

export type CropCode = "paddy" | "chilli" | "tomato";
export type LanguageCode = "te" | "en";
export type DataStatus = "live" | "stale" | "demo" | "unavailable";
export type WeatherRecordType = "observation" | "forecast" | "warning";
export type AssistantEvidenceRecordType = "market_price" | "weather" | "advisory";

export const ALLOWED_CROPS: readonly CropCode[] = ["paddy", "chilli", "tomato"];
export const ALLOWED_LANGUAGES: readonly LanguageCode[] = ["te", "en"];
export const ALLOWED_WEATHER_TYPES: readonly WeatherRecordType[] = [
  "observation",
  "forecast",
  "warning",
];
export const SUPPORTED_STATE = "Andhra Pradesh" as const;
export const SUPPORTED_DISTRICT = "Guntur" as const;
export const DEFAULT_MARKET_LIMIT = 30;
export const MAX_MARKET_LIMIT = 100;
export const DEFAULT_TREND_DAYS = 7;
export const MAX_QUESTION_LENGTH = 1000;

export interface SourceInfo {
  sourceId: string;
  name: string;
  url: string | null;
  attribution: string | null;
}

export interface ApiError {
  code: string;
  message: string;
  retryable: boolean;
}

export interface ApiErrorResponse {
  error: ApiError;
}

export interface MarketPriceObservation {
  id: string;
  market: string;
  commodity: string;
  variety: string | null;
  grade: string | null;
  observedOn: string;
  minPrice: number | null;
  modalPrice: number | null;
  maxPrice: number | null;
  currency: "INR";
  unit: string | null;
  sourceId: string;
  sourceName: string;
  sourceUrl: string | null;
  fetchedAt: string;
  isDemo: boolean;
}

export interface MarketPriceResponse {
  dataStatus: DataStatus;
  district: typeof SUPPORTED_DISTRICT;
  state: typeof SUPPORTED_STATE;
  crop: CropCode;
  fetchedAt: string;
  observations: MarketPriceObservation[];
  sources: SourceInfo[];
  message: string | null;
}

export interface PriceTrendPeriod {
  from: string;
  to: string;
  label: string;
}

export interface PriceTrendPoint {
  observedOn: string;
  market: string;
  modalPrice: number | null;
  currency: "INR";
  unit: string | null;
  sourceId: string;
  isDemo: boolean;
}

export interface PriceTrendResponse {
  dataStatus: DataStatus;
  district: typeof SUPPORTED_DISTRICT;
  state: typeof SUPPORTED_STATE;
  crop: CropCode;
  period: PriceTrendPeriod;
  fetchedAt: string;
  points: PriceTrendPoint[];
  sources: SourceInfo[];
  message: string | null;
}

export interface AssistantRequest {
  question: string;
  language: LanguageCode;
  crop?: CropCode;
}
