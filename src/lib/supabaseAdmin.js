import { createClient } from '@supabase/supabase-js'

// Uses the service-role key to bypass RLS for admin operations (staff creation).
// Add VITE_SUPABASE_SERVICE_ROLE_KEY to your .env — keep this value server-side
// in production. For a local restaurant system on a private network this is acceptable.
export const supabaseAdmin = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY ?? '',
  { auth: { autoRefreshToken: false, persistSession: false } }
)
