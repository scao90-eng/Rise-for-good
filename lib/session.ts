import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { supabaseConfigured } from '@/lib/supabase/env';

export type Profilo = { id: string; nome: string; email: string; ruolo: 'admin' | 'tutor'; attivo: boolean };

// Utente + profilo della richiesta corrente (una volta per render).
export const getSession = cache(async () => {
  if (!supabaseConfigured()) return null;
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profilo } = await supabase.from('profili').select('*').eq('id', user.id).maybeSingle();
  const p = (profilo ?? { id: user.id, nome: user.email ?? '', email: user.email ?? '', ruolo: 'tutor', attivo: false }) as Profilo;
  return { supabase, user, profilo: p, isAdmin: p.ruolo === 'admin' && p.attivo };
});

export async function requireSession() {
  const s = await getSession();
  if (!s) redirect('/login');
  if (!s.profilo.attivo) redirect('/login?error=disattivo');
  return s;
}

// Pagine e azioni riservate all'amministrazione (conti, fatture, impostazioni).
export async function requireAdmin() {
  const s = await requireSession();
  if (!s.isAdmin) redirect('/studentesse?error=' + encodeURIComponent('Sezione riservata all\'amministrazione.'));
  return s;
}

const withParam = (path: string, key: string, msg: string) =>
  `${path}${path.includes('?') ? '&' : '?'}${key}=${encodeURIComponent(msg)}`;
export const fail = (path: string, msg: string): never => redirect(withParam(path, 'error', msg));
export const done = (path: string, msg: string): never => redirect(withParam(path, 'ok', msg));
