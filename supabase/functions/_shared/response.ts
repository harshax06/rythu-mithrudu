/**
 * Standard JSON and error response builders matching API_CONTRACT.md.
 * Never expose stack traces, SQL details, or secrets in HTTP responses.
 */

import type { ApiError, ApiErrorResponse } from "./types.ts";
import { ValidationError } from "./validation.ts";

export interface ResponseOptions {
  status?: number;
  corsHeaders?: Record<string, string>;
  headers?: Record<string, string>;
}

export function jsonResponse<T>(body: T, options: ResponseOptions = {}): Response {
  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...(options.corsHeaders ?? {}),
    ...(options.headers ?? {}),
  };

  return new Response(JSON.stringify(body), {
    status: options.status ?? 200,
    headers,
  });
}

export function errorResponse(error: ApiError, options: ResponseOptions = {}): Response {
  const body: ApiErrorResponse = {
    error: {
      code: error.code,
      message: error.message,
      retryable: error.retryable,
    },
  };

  return jsonResponse(body, {
    status: options.status ?? 400,
    ...(options.corsHeaders ? { corsHeaders: options.corsHeaders } : {}),
    ...(options.headers ? { headers: options.headers } : {}),
  });
}

export function errorFromException(error: unknown, corsHeaders?: Record<string, string>): Response {
  if (error instanceof ValidationError) {
    return errorResponse(
      {
        code: error.code,
        message: error.message,
        retryable: false,
      },
      {
        status: error.status,
        ...(corsHeaders ? { corsHeaders } : {}),
      },
    );
  }

  return errorResponse(
    {
      code: "INTERNAL_ERROR",
      message: "An unexpected server error occurred.",
      retryable: true,
    },
    {
      status: 500,
      ...(corsHeaders ? { corsHeaders } : {}),
    },
  );
}
