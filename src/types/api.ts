/**
 * Canonical API types aligned with API_CONTRACT.md.
 * Do not rename fields or add unapproved endpoints without updating the spec.
 */

export type CropCode = "paddy" | "chilli" | "tomato";
export type LanguageCode = "te" | "en";
export type DataStatus = "live" | "stale" | "demo" | "unavailable";
export type WeatherRecordType = "observation" | "forecast" | "warning";
export type AssistantEvidenceRecordType = "market_price" | "weather" | "advisory";

export type ApiErrorCode =
  | "INVALID_CROP"
  | "INVALID_PARAMETER"
  | "INVALID_REQUEST"
  | "QUESTION_TOO_LONG"
  | "PROVIDER_UNAVAILABLE"
  | "INTERNAL_ERROR"
  | "CONFIG_MISSING"
  | "NETWORK_ERROR"
  | "HTTP_ERROR";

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

/* -------------------------------------------------------------------------- */
/* GET /market-prices                                                         */
/* -------------------------------------------------------------------------- */

export interface MarketPricesParams {
  crop: CropCode;
  district?: "Guntur";
  limit?: number;
  includeDemo?: boolean;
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
  district: "Guntur";
  state: "Andhra Pradesh";
  crop: CropCode;
  fetchedAt: string;
  observations: MarketPriceObservation[];
  sources: SourceInfo[];
  message: string | null;
}

/* -------------------------------------------------------------------------- */
/* GET /price-trends                                                          */
/* -------------------------------------------------------------------------- */

export interface PriceTrendsParams {
  crop: CropCode;
  district?: "Guntur";
  days?: 7;
  includeDemo?: boolean;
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
  district: "Guntur";
  state: "Andhra Pradesh";
  crop: CropCode;
  period: PriceTrendPeriod;
  fetchedAt: string;
  points: PriceTrendPoint[];
  sources: SourceInfo[];
  message: string | null;
}

/* -------------------------------------------------------------------------- */
/* GET /weather                                                               */
/* -------------------------------------------------------------------------- */

export interface WeatherParams {
  district?: "Guntur";
  types?: WeatherRecordType[];
}

export interface WeatherRecord {
  id: string;
  recordType: WeatherRecordType;
  locationName: string | null;
  issuedAt: string | null;
  observedAt: string | null;
  validFrom: string | null;
  validTo: string | null;
  summary: string | null;
  details: Record<string, unknown>;
  sourceId: string;
  sourceName: string;
  sourceUrl: string | null;
  fetchedAt: string;
  isDemo: boolean;
}

export interface WeatherResponse {
  dataStatus: DataStatus;
  district: "Guntur";
  state: "Andhra Pradesh";
  fetchedAt: string;
  records: WeatherRecord[];
  sources: SourceInfo[];
  message: string | null;
}

/* -------------------------------------------------------------------------- */
/* GET /advisories                                                            */
/* -------------------------------------------------------------------------- */

export interface AdvisoriesParams {
  crop: CropCode;
  district?: "Guntur";
  language?: LanguageCode;
  includeExpired?: boolean;
}

export interface AdvisoryRecord {
  id: string;
  title: string;
  content: string;
  issuedAt: string | null;
  validFrom: string | null;
  validTo: string | null;
  sourceId: string;
  sourceName: string;
  sourceUrl: string | null;
  fetchedAt: string;
  isDemo: boolean;
}

export interface AdvisoriesResponse {
  dataStatus: DataStatus;
  district: "Guntur";
  state: "Andhra Pradesh";
  crop: CropCode;
  language: LanguageCode;
  fetchedAt: string;
  advisories: AdvisoryRecord[];
  sources: SourceInfo[];
  message: string | null;
}

/* -------------------------------------------------------------------------- */
/* POST /assistant                                                            */
/* -------------------------------------------------------------------------- */

export interface AssistantRequest {
  question: string;
  language?: LanguageCode;
  crop?: CropCode;
}

export interface AssistantEvidence {
  recordType: AssistantEvidenceRecordType;
  recordId: string;
  summary: string;
  sourceId: string;
  sourceName: string;
  sourceUrl: string | null;
  observedAt: string | null;
  fetchedAt: string;
  isDemo: boolean;
}

export interface AssistantResponse {
  answer: string;
  language: LanguageCode;
  dataStatus: DataStatus;
  fetchedAt: string;
  evidence: AssistantEvidence[];
  limitations: string[];
}
