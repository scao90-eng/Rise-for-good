'use server';

import { revalidatePath } from 'next/cache';
import { requireSession, fail, done } from '@/lib/session';
import { parseImporto, metodoLabel, METODI } from '@/lib/format';
import { modelloAttivita, type Attivita } from '@/lib/documenti';
import type { DatiPresaVisione } from '@/lib/pdf/presaVisione';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const METODI_OK = new Set<string>(METODI.map((m) => m.id));

// Link di iscrizione "aperto" (come sul vecchio Editor presa visione):
// si preparano solo le condizioni economiche con le scadenze composte a mano;
// la persona inserisce i suoi dati e firma. Persona, iscrizione e rate nascono dalla firma.
export async function creaLinkIscrizione(formData: FormData) {
  const { supabase } = await requireSession();
  const back = '/link';

  const percorsoId = str(formData, 'percorso_id');
  const nome = str(formData, 'nome');
  const totale = parseImporto(formData.get('totale'));
  const tipologia = str(formData, 'tipologia');
  const misto = tipologia === 'misto';
  const metodoAcconto = str(formData, 'metodo_acconto');
  const metodoRate = str(formData, 'metodo_rate');

  if (!percorsoId) fail(back, 'Scegli il percorso.');
  if (!(totale > 0)) fail(back, 'Inserisci il totale del percorso.');
  if (misto ? !METODI_OK.has(metodoAcconto) || !METODI_OK.has(metodoRate) : !METODI_OK.has(tipologia)) fail(back, 'Scegli il metodo di pagamento.');

  // Scadenze composte a mano: una riga per mese, data e importo liberi.
  let righe: { scadenza: string; importo: string }[] = [];
  try {
    righe = JSON.parse(str(formData, 'scadenze_json') || '[]');
  } catch {
    fail(back, 'Scadenze non valide.');
  }
  const piene = righe.filter((r) => r.scadenza || r.importo);
  if (!piene.length) fail(back, 'Inserisci almeno una scadenza.');
  const rate = piene.map((r, i) => ({
    numero: misto ? i : i + 1, // con il pagamento misto la prima riga è l'acconto
    scadenza: /^\d{4}-\d{2}-\d{2}$/.test(r.scadenza) ? r.scadenza : null,
    importo: parseImporto(r.importo),
  }));
  if (rate.some((r) => !r.scadenza || !(r.importo > 0))) fail(back, 'Ogni scadenza compilata deve avere data e importo.');

  // Il percorso deve essere visibile (le regole di accesso limitano i collaboratori alle loro attività).
  const { data: percorso } = await supabase.from('percorsi').select('*, attivita(*)').eq('id', percorsoId).single();
  if (!percorso) return fail(back, 'Percorso non trovato.');
  const a = percorso.attivita as Attivita | null;
  if (!a?.firma_richiesta) return fail(back, 'Questa attività non prevede un documento da firmare.');
  const modello = modelloAttivita(a);
  if (!modello.condizioni.length) return fail(back, 'Manca il testo delle condizioni di questa attività (Attività e percorsi).');

  const dati: DatiPresaVisione = {
    nome, email: '', telefono: null,
    percorso: percorso.nome, edizione: percorso.edizione ?? '', durata: percorso.durata ?? '', modalita: percorso.modalita ?? '',
    totale, metodo: misto ? metodoRate : tipologia,
    metodo_testo: misto ? `Acconto con ${metodoLabel(metodoAcconto)} + rate con ${metodoLabel(metodoRate)}` : undefined,
    rate: rate.map((r) => ({ numero: r.numero, importo: r.importo, scadenza: r.scadenza })),
    intestazione: a.doc_sottotitolo,
    ...modello,
    aperto: { percorso_id: percorso.id },
  };
  const { data: doc, error } = await supabase.from('documenti').insert({
    tipo: 'presa_visione',
    titolo: `${modello.titolo} — ${percorso.nome}${percorso.edizione ? ' ' + percorso.edizione : ''}`,
    persona_id: null, iscrizione_id: null, dati,
  }).select('id').single();
  if (error || !doc) return fail(back, 'Non riesco a creare il link.');
  revalidatePath('/', 'layout');
  done(`${back}?nuovo=${doc.id}`, 'Link creato: copialo o mandalo su WhatsApp.');
}
