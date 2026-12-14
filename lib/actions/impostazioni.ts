'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin, fail, done } from '@/lib/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { parseImporto } from '@/lib/format';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

export async function salvaSocieta(formData: FormData) {
  const { supabase } = await requireAdmin();
  const back = '/impostazioni';
  const aliquota = parseImporto(formData.get('imposta_aliquota'));
  const campi = ['ragione_sociale', 'nif', 'indirizzo', 'cap', 'citta', 'provincia', 'paese', 'email', 'telefono',
    'iban', 'imposta_nome', 'nota_fattura', 'serie_fattura', 'intestazione_documenti'] as const;
  const upd: Record<string, string | number> = {};
  for (const c of campi) upd[c] = str(formData, c);
  upd.imposta_aliquota = Number.isFinite(aliquota) ? aliquota : 0;
  upd.fatturazione_dal = str(formData, 'fatturazione_dal') || '2027-01-01';
  if (!upd.ragione_sociale || !upd.serie_fattura) fail(back, 'Ragione sociale e serie fattura sono obbligatorie.');
  const { error } = await supabase.from('societa').update(upd).eq('id', 1);
  if (error) fail(back, 'Salvataggio non riuscito.');
  revalidatePath('/', 'layout');
  done(back, 'Dati della società salvati.');
}

// Crea l'account di una tutor (o di un'altra admin) con una password provvisoria.
export async function invitaUtente(formData: FormData) {
  await requireAdmin();
  const back = '/impostazioni';
  const admin = createAdminClient();
  if (!admin) return fail(back, 'Manca SUPABASE_SERVICE_ROLE_KEY nelle variabili d\'ambiente.');
  const email = str(formData, 'email').toLowerCase();
  const nome = str(formData, 'nome');
  const password = str(formData, 'password');
  const ruolo = str(formData, 'ruolo') === 'admin' ? 'admin' : 'tutor';
  if (!email || password.length < 8) return fail(back, 'Email e password provvisoria (almeno 8 caratteri) sono obbligatorie.');
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { nome } });
  if (error || !data.user) return fail(back, 'Creazione non riuscita: ' + (error?.message ?? ''));
  await admin.from('profili').upsert({ id: data.user.id, nome: nome || email, email, ruolo, attivo: true });
  revalidatePath(back);
  done(back, `Account creato per ${email}. Comunica la password provvisoria in privato.`);
}

export async function aggiornaUtente(formData: FormData) {
  const { supabase, user } = await requireAdmin();
  const id = str(formData, 'id');
  if (id === user.id) return fail('/impostazioni', 'Non puoi modificare il tuo stesso ruolo.');
  await supabase.from('profili').update({
    ruolo: str(formData, 'ruolo') === 'admin' ? 'admin' : 'tutor',
    attivo: formData.get('attivo') === 'on',
  }).eq('id', id);
  revalidatePath('/impostazioni');
  done('/impostazioni', 'Utente aggiornato.');
}

export async function salvaPercorso(formData: FormData) {
  const { supabase } = await requireAdmin();
  const back = '/percorsi';
  const id = str(formData, 'id');
  const prezzo = parseImporto(formData.get('prezzo_listino'));
  const row = {
    nome: str(formData, 'nome'), edizione: str(formData, 'edizione'), data_inizio: str(formData, 'data_inizio') || null,
    durata: str(formData, 'durata'), modalita: str(formData, 'modalita'),
    prezzo_listino: Number.isFinite(prezzo) ? prezzo : null, attivo: formData.get('attivo') === 'on',
  };
  if (!row.nome) fail(back, 'Il nome del percorso è obbligatorio.');
  const { error } = id ? await supabase.from('percorsi').update(row).eq('id', id) : await supabase.from('percorsi').insert(row);
  if (error) fail(back, 'Salvataggio non riuscito.');
  revalidatePath('/', 'layout');
  done(back, 'Percorso salvato.');
}
