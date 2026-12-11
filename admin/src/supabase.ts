import { createClient, SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

if (!url || !anonKey) {
  throw new Error('VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY manquants (voir admin/.env.example).');
}

/**
 * Public key only, like the game. The team password travels in the
 * `x-admin-password` header and is checked by is_admin() in the database
 * (supabase/migrations/0008_admin_password.sql). No Supabase Auth session.
 */
export function clientFor(password: string): SupabaseClient {
  return createClient(url!, anonKey!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { 'x-admin-password': password } },
  });
}

const STORAGE_KEY = 'terrcatt-admin/password';

/** Remembered on this browser until « Se déconnecter ». */
export function storedPassword(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function rememberPassword(password: string | null) {
  try {
    if (password) localStorage.setItem(STORAGE_KEY, password);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Private mode: the password is simply asked again next time.
  }
}
