'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin, fail, done } from '@/lib/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { parseImporto, oggi } from '@/lib/format';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

// Il file passa dalla server action: Vercel accetta richieste fino a ~4,5 MB.
const MAX_FILE = 4 * 1024 * 1024;
const TIPI: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic' };

const nomeSicuro = (s: string) => s.normalize('NFD').replace(/[^\w.-]+/g, '_').replace(/_+/g, '_').slice(0, 80);

/** Carica il file nello storage privato. Ritorna path e nome originale, null se non c'è file, o un messaggio d'errore. */
async function caricaAllegato(formData: FormData, data: string): Promise<{ path: string; nome: string } | null | string> {
  const f = formData.get('allegato');
  if (!(f instanceof File) || f.size === 0) return null;
  const ext = TIPI[f.type] ?? (/\.pdf$/i.test(f.name) ? 'pdf' : null);
  if (!ext) return 'Il file deve essere un PDF o una foto (JPG, PNG).';
  if (f.size > MAX_FILE) return 'Il file supera 4 MB: comprimi il PDF o fai una foto più leggera.';
  const admin = createAdminClient();
  if (!admin) return 'Archivio file non configurato (manca SUPABASE_SERVICE_ROLE_KEY).';
  const base = nomeSicuro(f.name.replace(/\.[^.]+$/, '')) || 'fattura';
  const path = `spese/${data.slice(0, 4)}/${crypto.randomUUID()}-${base}.${ext}`;
  const { error } = await admin.storage.from('documenti').upload(path, Buffer.from(await f.arrayBuffer()), {
    contentType: f.type || 'application/pdf', upsert: false,
  });
  if (error) return 'Caricamento del file non riuscito.';
  return { path, nome: f.name.slice(0, 200) };
}

export async function aggiungiMovimento(formData: FormData) {
  const { supabase } = await requireAdmin();
  const back = '/conti';
  const tipo = str(formData, 'tipo');
  const importo = parseImporto(formData.get('importo'));
  const descrizione = str(formData, 'descrizione');
  const data = str(formData, 'data') || oggi();
  if (!['entrata', 'spesa', 'dividendo'].includes(tipo)) fail(back, 'Tipo non valido.');
  if (!descrizione || !(importo > 0)) fail(back, 'Descrizione e importo sono obbligatori.');
  const file = await caricaAllegato(formData, data);
  if (typeof file === 'string') fail(back, file);
  const all = file as { path: string; nome: string } | null;
  const { error } = await supabase.from('movimenti').insert({
    tipo, categoria: str(formData, 'categoria') || 'altro', descrizione, importo, data,
    metodo: str(formData, 'metodo') || null,
    attivita_id: str(formData, 'attivita_id') || null,
    fornitore: str(formData, 'fornitore') || null,
    numero_documento: str(formData, 'numero_documento') || null,
    allegato_path: all?.path ?? null, allegato_nome: all?.nome ?? null,
  });
  if (error) {
    if (all) await createAdminClient()?.storage.from('documenti').remove([all.path]);
    fail(back, 'Salvataggio non riuscito.');
  }
  revalidatePath('/', 'layout');
  done(back, all ? 'Movimento registrato con la fattura allegata.' : 'Movimento registrato.');
}

/** Allega (o sostituisce) il file di un movimento già registrato. */
export async function allegaFile(formData: FormData) {
  const { supabase } = await requireAdmin();
  const anno = str(formData, 'anno');
  const back = '/conti' + (/^\d{4}$/.test(anno) ? `?anno=${anno}` : '');
  const id = str(formData, 'id');
  const { data: m } = await supabase.from('movimenti').select('id, data, allegato_path').eq('id', id).maybeSingle();
  if (!m) return fail(back, 'Movimento non trovato.');
  const file = await caricaAllegato(formData, m.data);
  if (typeof file === 'string') return fail(back, file);
  if (!file) return fail(back, 'Scegli un file da allegare.');
  const { error } = await supabase.from('movimenti').update({ allegato_path: file.path, allegato_nome: file.nome }).eq('id', id);
  const admin = createAdminClient();
  if (error) { await admin?.storage.from('documenti').remove([file.path]); return fail(back, 'Salvataggio non riuscito.'); }
  if (m.allegato_path) await admin?.storage.from('documenti').remove([m.allegato_path]);
  revalidatePath('/conti');
  done(back, 'File allegato.');
}

export async function eliminaMovimento(formData: FormData) {
  const { supabase } = await requireAdmin();
  const { data: m } = await supabase.from('movimenti').delete().eq('id', str(formData, 'id')).select('allegato_path').maybeSingle();
  if (m?.allegato_path) await createAdminClient()?.storage.from('documenti').remove([m.allegato_path]);
  revalidatePath('/', 'layout');
  done('/conti', 'Movimento eliminato.');
}
