import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** False when the VITE_ env vars are missing; the app shows a setup message instead of crashing. */
export const supabaseConfigured = Boolean(url && anonKey)

// createClient throws on an empty URL, so fall back to a placeholder when unconfigured.
export const supabase = createClient(url || 'http://localhost', anonKey || 'missing-anon-key', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})

/** Query helpers for the non-public schemas (both must be listed in the API's exposed schemas). */
export const nutrition = () => supabase.schema('nutrition')
export const core = () => supabase.schema('core')
export const drums = () => supabase.schema('drums')
