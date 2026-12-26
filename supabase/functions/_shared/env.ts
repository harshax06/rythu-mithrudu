/**
 * Secure server-side environment access for Supabase Edge Functions (Deno 2).
 *
 * Security rules:
 * - Never return or log secret values (e.g. SUPABASE_SERVICE_ROLE_KEY).
 * - Only read secrets inside Edge Functions, never in frontend VITE_* variables.
 * - Localhost dev origins are NEVER included by default in production.
 */

const LOCAL_DEV_ORIGINS = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];

function readDenoEnv(name: string): string | undefined {
  const denoGlobal = (globalThis as { Deno?: { env?: { get(key: string): string | undefined } } })
    .Deno;
  return denoGlobal?.env?.get(name);
}

export function getOptionalEnv(name: string): string | undefined {
  const value = readDenoEnv(name)?.trim();
  return value ? value : undefined;
}

export function getRequiredEnv(name: string): string {
  const value = getOptionalEnv(name);
  if (!value) {
    throw new Error(`Missing required server environment variable: ${name}`);
  }
  return value;
}

export function getAllowedOrigins(): string[] {
  const origins = new Set<string>();
  const configured = getOptionalEnv("FRONTEND_ORIGIN");

  if (configured) {
    for (const part of configured.split(",")) {
      const origin = part.trim().replace(/\/+$/, "");
      if (origin && origin !== "*") origins.add(origin);
    }
  }

  const allowLocalDev = getOptionalEnv("ALLOW_LOCAL_DEV_ORIGINS")?.toLowerCase() === "true";
  if (allowLocalDev) {
    for (const origin of LOCAL_DEV_ORIGINS) {
      origins.add(origin);
    }
  }

  return Array.from(origins);
}

export interface SupabaseServerConfig {
  supabaseUrl: string;
  serviceRoleKey: string;
}

export function getSupabaseServerConfig(): SupabaseServerConfig {
  return {
    supabaseUrl: getRequiredEnv("SUPABASE_URL"),
    serviceRoleKey: getRequiredEnv("SUPABASE_SERVICE_ROLE_KEY"),
  };
}
