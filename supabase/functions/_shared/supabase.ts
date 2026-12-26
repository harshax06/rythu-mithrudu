/**
 * Server-side Supabase PostgreSQL client factory for Edge Functions (Deno 2).
 *
 * Security:
 * - Uses SUPABASE_SERVICE_ROLE_KEY strictly inside server-side Edge Functions.
 * - Never exposes credentials to the browser.
 * - Disables session persistence and token auto-refresh for stateless calls.
 */

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

import { getSupabaseServerConfig } from "./env.ts";

export function createServiceRoleClient(): SupabaseClient {
  const { supabaseUrl, serviceRoleKey } = getSupabaseServerConfig();
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
