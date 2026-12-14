'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { supabaseConfigured } from '@/lib/supabase/env';

const safeNext = (n: string) => (n.startsWith('/') && !n.startsWith('//') ? n : '/oggi');

export async function signIn(formData: FormData) {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  const next = String(formData.get('next') ?? '/oggi') || '/oggi';
  if (!supabaseConfigured()) redirect('/login?error=config');
  if (!email || !password) redirect(`/login?error=missing&next=${encodeURIComponent(next)}`);
  const { error } = await createClient().auth.signInWithPassword({ email, password });
  if (error) redirect(`/login?error=credentials&next=${encodeURIComponent(next)}`);
  revalidatePath('/', 'layout');
  redirect(safeNext(next));
}

export async function resetPassword(formData: FormData) {
  const email = String(formData.get('email') ?? '').trim();
  if (!supabaseConfigured() || !email) redirect('/login?error=missing');
  const site = process.env.NEXT_PUBLIC_APP_URL ?? '';
  await createClient().auth.resetPasswordForEmail(email, { redirectTo: `${site}/login` });
  redirect('/login?ok=reset');
}

export async function signOut() {
  if (supabaseConfigured()) await createClient().auth.signOut();
  revalidatePath('/', 'layout');
  redirect('/login');
}
