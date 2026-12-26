import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let client: SupabaseClient | null = null

/**
 * Ein gemeinsamer Service-Role-Client für alle Anfragen. Ein Client pro Anfrage
 * blieb für immer im Speicher, weil supabase-js im Server einen Timer für die
 * Login-Erneuerung startet, der nie endet (Ausfall 24./25.12.2026).
 */
export function serviceClient(): SupabaseClient {
  client ??= createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  })
  return client
}
