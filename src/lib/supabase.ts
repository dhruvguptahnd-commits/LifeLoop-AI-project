import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
const legacyAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
export const supabasePublicKey = publishableKey || legacyAnonKey;

const isPlaceholderUrl = !supabaseUrl || supabaseUrl.includes('your-project-ref');
const isPlaceholderKey =
  !supabasePublicKey ||
  supabasePublicKey.includes('your-supabase-publishable-key') ||
  supabasePublicKey.includes('your-supabase-anon-key');

export const isSupabaseConfigured = Boolean(!isPlaceholderUrl && !isPlaceholderKey);

export const supabaseMissingConfigReason: string | null = isSupabaseConfigured
  ? null
  : isPlaceholderUrl && isPlaceholderKey
    ? 'Missing VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local.'
    : isPlaceholderUrl
      ? 'Missing VITE_SUPABASE_URL in .env.local.'
      : 'Missing VITE_SUPABASE_PUBLISHABLE_KEY (or VITE_SUPABASE_ANON_KEY) in .env.local.';

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabasePublicKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
