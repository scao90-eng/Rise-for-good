// Lettura centralizzata delle variabili Supabase.
// Supporta il nuovo nome "publishable" (sb_publishable_...) con fallback al
// vecchio "anon". Sono chiavi pubbliche (sicure lato browser).
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';

export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  '';

export function supabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

// Next.js mette in cache le fetch lato server: i dati del gestionale devono
// essere sempre freschi (es. un documento appena firmato), quindi niente cache.
export const noStoreFetch: typeof fetch = (input, init) => fetch(input, { ...init, cache: 'no-store' });
