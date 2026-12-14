'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin, fail, done } from '@/lib/session';
import { parseImporto, oggi } from '@/lib/format';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

export async function aggiungiMovimento(formData: FormData) {
  const { supabase } = await requireAdmin();
  const back = '/conti';
  const tipo = str(formData, 'tipo');
  const importo = parseImporto(formData.get('importo'));
  const descrizione = str(formData, 'descrizione');
  if (!['entrata', 'spesa', 'dividendo'].includes(tipo)) fail(back, 'Tipo non valido.');
  if (!descrizione || !(importo > 0)) fail(back, 'Descrizione e importo sono obbligatori.');
  const { error } = await supabase.from('movimenti').insert({
    tipo, categoria: str(formData, 'categoria') || 'altro', descrizione, importo,
    data: str(formData, 'data') || oggi(), metodo: str(formData, 'metodo') || null,
    attivita_id: str(formData, 'attivita_id') || null,
  });
  if (error) fail(back, 'Salvataggio non riuscito.');
  revalidatePath('/', 'layout');
  done(back, 'Movimento registrato.');
}

export async function eliminaMovimento(formData: FormData) {
  const { supabase } = await requireAdmin();
  await supabase.from('movimenti').delete().eq('id', str(formData, 'id'));
  revalidatePath('/', 'layout');
  done('/conti', 'Movimento eliminato.');
}
