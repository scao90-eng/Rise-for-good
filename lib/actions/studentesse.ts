'use server';

import { revalidatePath } from 'next/cache';
import { requireSession, fail, done } from '@/lib/session';
import { generaPiano } from '@/lib/rate';
import { parseImporto, oggi } from '@/lib/format';
import type { DatiPresaVisione } from '@/lib/pdf/presaVisione';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const opt = (f: FormData, k: string) => str(f, k) || null;

// Nuova iscrizione: anagrafica (nuova o esistente) + piano rate + link di firma, in un passaggio.
export async function creaIscrizione(formData: FormData) {
  const { supabase, user } = await requireSession();
  const back = '/studentesse/nuova';

  let personaId = str(formData, 'persona_id');
  const nome = str(formData, 'nome');
  const email = str(formData, 'email').toLowerCase();
  const percorsoId = str(formData, 'percorso_id');
  const metodo = str(formData, 'metodo') || 'bonifico';
  const totale = parseImporto(formData.get('totale'));
  const acconto = parseImporto(formData.get('acconto')) || 0;
  const nRate = Number(str(formData, 'n_rate') || 0);
  const primaScadenza = str(formData, 'prima_scadenza');
  const pianoManuale = str(formData, 'piano_json');

  if (!personaId && (!nome || !email)) fail(back, 'Nome ed email della studentessa sono obbligatori.');
  if (!percorsoId) fail(back, 'Scegli il percorso.');
  if (!(totale > 0)) fail(back, 'Inserisci il totale del percorso.');

  // Piano: quello modificato a mano nella pagina, oppure generato automaticamente.
  let piano: { numero: number; importo: number; scadenza: string }[];
  try {
    piano = pianoManuale
      ? (JSON.parse(pianoManuale) as typeof piano).map((r) => ({ numero: Number(r.numero), importo: Number(r.importo), scadenza: String(r.scadenza) }))
      : generaPiano({ totale, acconto, nRate, primaScadenza: primaScadenza || oggi() });
  } catch {
    return fail(back, 'Piano rate non valido.');
  }
  if (!piano.length) fail(back, 'Il piano rate è vuoto.');
  if (piano.some((r) => !(r.importo >= 0) || !/^\d{4}-\d{2}-\d{2}$/.test(r.scadenza))) fail(back, 'Ogni rata deve avere importo e data.');
  const sommaPiano = Math.round(piano.reduce((a, r) => a + r.importo, 0) * 100) / 100;
  if (Math.abs(sommaPiano - totale) > 0.01) fail(back, `Le rate sommano ${sommaPiano.toFixed(2)} € ma il totale è ${totale.toFixed(2)} €.`);

  if (!personaId) {
    const { data: p, error } = await supabase.from('persone').insert({
      nome, email, telefono: opt(formData, 'telefono'), codice_fiscale: opt(formData, 'codice_fiscale'),
      indirizzo: opt(formData, 'indirizzo'), note: opt(formData, 'note'),
    }).select('id').single();
    if (error || !p) return fail(back, 'Non riesco a salvare la studentessa.');
    personaId = p.id;
  }

  const { data: persona } = await supabase.from('persone').select('*').eq('id', personaId).single();
  const { data: percorso } = await supabase.from('percorsi').select('*').eq('id', percorsoId).single();
  const { data: societa } = await supabase.from('societa').select('intestazione_documenti').eq('id', 1).single();
  if (!persona || !percorso) return fail(back, 'Studentessa o percorso non trovati.');

  const { data: iscr, error: e1 } = await supabase.from('iscrizioni').insert({
    persona_id: personaId, percorso_id: percorsoId, tutor_id: user.id, totale, metodo,
    stato: 'da_firmare', note: opt(formData, 'note_iscrizione'),
  }).select('id').single();
  if (e1 || !iscr) return fail(back, 'Non riesco a creare l\'iscrizione.');

  const { error: e2 } = await supabase.from('rate').insert(piano.map((r) => ({ ...r, iscrizione_id: iscr.id })));
  if (e2) return fail(back, 'Non riesco a salvare il piano rate.');

  const dati: DatiPresaVisione = {
    nome: persona.nome, email: persona.email ?? '', telefono: persona.telefono,
    percorso: percorso.nome, edizione: percorso.edizione, durata: percorso.durata, modalita: percorso.modalita,
    totale, metodo, rate: piano.map((r) => ({ numero: r.numero, importo: r.importo, scadenza: r.scadenza })),
    intestazione: societa?.intestazione_documenti ?? '',
  };
  const { error: e3 } = await supabase.from('documenti').insert({
    tipo: 'presa_visione', titolo: `Presa visione — ${percorso.nome}${percorso.edizione ? ' ' + percorso.edizione : ''}`,
    persona_id: personaId, iscrizione_id: iscr.id, dati,
  });
  if (e3) return fail(back, 'Iscrizione creata, ma non riesco a creare il link di firma.');

  revalidatePath('/', 'layout');
  done(`/studentesse/${personaId}`, 'Iscrizione creata: copia il link e mandalo su WhatsApp per la firma.');
}

export async function aggiornaPersona(formData: FormData) {
  const { supabase } = await requireSession();
  const id = str(formData, 'id');
  const back = `/studentesse/${id}`;
  if (!str(formData, 'nome')) fail(back, 'Il nome è obbligatorio.');
  const { error } = await supabase.from('persone').update({
    nome: str(formData, 'nome'), email: opt(formData, 'email')?.toLowerCase() ?? null,
    telefono: opt(formData, 'telefono'), codice_fiscale: opt(formData, 'codice_fiscale'),
    indirizzo: opt(formData, 'indirizzo'), note: opt(formData, 'note'),
  }).eq('id', id);
  if (error) fail(back, 'Salvataggio non riuscito.');
  revalidatePath(back);
  done(back, 'Dati aggiornati.');
}

export async function cambiaStatoIscrizione(formData: FormData) {
  const { supabase } = await requireSession();
  const id = str(formData, 'id');
  const personaId = str(formData, 'persona_id');
  const stato = str(formData, 'stato');
  const { error } = await supabase.from('iscrizioni').update({ stato }).eq('id', id);
  if (error) fail(`/studentesse/${personaId}`, 'Solo l\'amministrazione può cambiare lo stato.');
  revalidatePath('/', 'layout');
  done(`/studentesse/${personaId}`, 'Stato aggiornato.');
}
