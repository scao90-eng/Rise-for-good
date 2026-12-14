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
    'iban', 'imposta_nome', 'nota_fattura', 'serie_fattura'] as const;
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
  const attivita = formData.getAll('attivita').map(String).filter(Boolean);
  if (attivita.length) await admin.from('collaboratori_attivita').insert(attivita.map((a) => ({ profilo_id: data.user.id, attivita_id: a })));
  revalidatePath(back);
  done(back, `Account creato per ${email}. Comunica la password provvisoria in privato.`);
}

export async function aggiornaUtente(formData: FormData) {
  const { supabase, user } = await requireAdmin();
  const back = '/impostazioni';
  const id = str(formData, 'id');
  const nome = str(formData, 'nome');
  if (!nome) return fail(back, 'Il nome è obbligatorio.');
  // Su se stessi si cambia solo il nome: ruolo e stato no (per non chiudersi fuori).
  const upd: Record<string, unknown> = { nome };
  if (id !== user.id) {
    upd.ruolo = str(formData, 'ruolo') === 'admin' ? 'admin' : 'tutor';
    upd.attivo = formData.get('attivo') === 'on';
  }
  const { error } = await supabase.from('profili').update(upd).eq('id', id);
  if (error) return fail(back, 'Salvataggio non riuscito.');
  if (id !== user.id) {
    const attivita = formData.getAll('attivita').map(String).filter(Boolean);
    await supabase.from('collaboratori_attivita').delete().eq('profilo_id', id);
    if (attivita.length) await supabase.from('collaboratori_attivita').insert(attivita.map((a) => ({ profilo_id: id, attivita_id: a })));
  }
  revalidatePath('/', 'layout');
  done(back, 'Persona aggiornata.');
}

// Impostazioni di un'attività: nome e documento da firmare all'iscrizione.
export async function salvaAttivita(formData: FormData) {
  const { supabase } = await requireAdmin();
  const back = '/percorsi';
  const id = str(formData, 'id');
  const row = {
    nome: str(formData, 'nome'),
    ha_iscrizioni: formData.get('ha_iscrizioni') === 'on',
    firma_richiesta: formData.get('firma_richiesta') === 'on',
    doc_titolo: str(formData, 'doc_titolo') || 'Presa visione e conferma iscrizione',
    doc_sottotitolo: str(formData, 'doc_sottotitolo'),
    doc_testo: str(formData, 'doc_testo') || null,
    // Il flag compare solo per le attività esistenti; una nuova nasce attiva.
    attiva: id ? formData.get('attiva') === 'on' : true,
  };
  if (!row.nome) return fail(back, 'Il nome dell\'attività è obbligatorio.');
  if (id) {
    const { error } = await supabase.from('attivita').update(row).eq('id', id);
    if (error) return fail(back, 'Salvataggio non riuscito.');
  } else {
    const slug = row.nome.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'attivita';
    const { error } = await supabase.from('attivita').insert({ ...row, slug: `${slug}-${Date.now().toString(36)}`, ordine: 50 });
    if (error) return fail(back, 'Creazione non riuscita.');
  }
  revalidatePath('/', 'layout');
  done(back, 'Attività salvata.');
}

export async function salvaPercorso(formData: FormData) {
  const { supabase } = await requireAdmin();
  const back = '/percorsi';
  const id = str(formData, 'id');
  const prezzo = parseImporto(formData.get('prezzo_listino'));
  const row = {
    attivita_id: str(formData, 'attivita_id'),
    nome: str(formData, 'nome'), edizione: str(formData, 'edizione'), data_inizio: str(formData, 'data_inizio') || null,
    durata: str(formData, 'durata'), modalita: str(formData, 'modalita'),
    prezzo_listino: Number.isFinite(prezzo) ? prezzo : null, attivo: formData.get('attivo') === 'on',
  };
  if (!row.nome || !row.attivita_id) fail(back, 'Attività e nome del percorso sono obbligatori.');
  const { error } = id ? await supabase.from('percorsi').update(row).eq('id', id) : await supabase.from('percorsi').insert(row);
  if (error) fail(back, 'Salvataggio non riuscito.');
  revalidatePath('/', 'layout');
  done(back, 'Percorso salvato.');
}
