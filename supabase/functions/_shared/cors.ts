/**
 * Narrow origin-allowlisted CORS helper aligned with API_CONTRACT.md.
 * - Production FRONTEND_ORIGIN is an explicit allowlist (no wildcards).
 * - Localhost origins require ALLOW_LOCAL_DEV_ORIGINS=true.
 * - Always preserves Vary: Origin.
 * - Requests without an Origin header (server-to-server) are allowed.
 */

import { getAllowedOrigins } from "./env.ts";

const ALLOWED_METHODS = "GET, POST, OPTIONS";
const ALLOWED_HEADERS = "apikey, authorization, content-type, x-client-info";

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, "");
}

export function isOriginAllowed(origin: string | null, allowedOrigins?: string[]): boolean {
  if (!origin) return true;
  const normalized = normalizeOrigin(origin);
  if (normalized === "*") return false;
  const allowlist = (allowedOrigins ?? getAllowedOrigins())
    .map(normalizeOrigin)
    .filter((entry) => entry && entry !== "*");
  return allowlist.includes(normalized);
}

export function buildCorsHeaders(
  request: Request,
  allowedOrigins?: string[],
): Record<string, string> {
  const origin = request.headers.get("origin");
  const headers: Record<string, string> = {
    Vary: "Origin",
    "Access-Control-Allow-Methods": ALLOWED_METHODS,
    "Access-Control-Allow-Headers": ALLOWED_HEADERS,
  };

  if (origin && isOriginAllowed(origin, allowedOrigins)) {
    headers["Access-Control-Allow-Origin"] = normalizeOrigin(origin);
  }

  return headers;
}

export function rejectDisallowedOrigin(
  request: Request,
  allowedOrigins?: string[],
): Response | null {
  const origin = request.headers.get("origin");
  if (!origin || isOriginAllowed(origin, allowedOrigins)) return null;

  return new Response(
    JSON.stringify({
      error: {
        code: "INVALID_REQUEST",
        message: "Origin is not allowed by CORS policy.",
        retryable: false,
      },
    }),
    {
      status: 403,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        Vary: "Origin",
      },
    },
  );
}

export function handleCorsPreflight(request: Request, allowedOrigins?: string[]): Response | null {
  if (request.method !== "OPTIONS") return null;

  const rejected = rejectDisallowedOrigin(request, allowedOrigins);
  if (rejected) return rejected;

  return new Response(null, {
    status: 204,
    headers: buildCorsHeaders(request, allowedOrigins),
  });
}
