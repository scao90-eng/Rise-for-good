import type { SupabaseClient } from '@supabase/supabase-js';
import { CLAUSOLE_LUCE, RISERVATEZZA, TITOLO_PRESA_VISIONE, condizioniDaTesto, type DatiPresaVisione } from '@/lib/pdf/presaVisione';

export type Attivita = {
  id: string; slug: string; nome: string; ha_iscrizioni: boolean; firma_richiesta: boolean;
  doc_titolo: string; doc_sottotitolo: string; doc_testo: string | null; logo: boolean; ordine: number; attiva: boolean;
};

// Testi del documento da firmare per un'attività: il suo testo, oppure quello storico di LUCE.
export function modelloAttivita(a: Attivita) {
  const testo = a.doc_testo?.trim();
  const luce = a.slug === 'luce';
  return {
    attivita: a.nome,
    titolo: a.doc_titolo || TITOLO_PRESA_VISIONE,
    sottotitolo: a.doc_sottotitolo,
    logo: a.logo,
    riservatezza: luce && !testo ? RISERVATEZZA : [],
    condizioni: testo ? condizioniDaTesto(testo) : luce ? CLAUSOLE_LUCE.map(([titolo, t]) => ({ titolo, testo: t })) : [],
  };
}

// Prepara i dati "congelati" del documento da firmare per un'iscrizione.
// null se l'attività non prevede firma (o non ha ancora il testo delle condizioni).
export async function datiDocumento(supabase: SupabaseClient, iscrizioneId: string) {
  const { data: i } = await supabase.from('iscrizioni')
    .select('id, totale, metodo, persone(*), percorsi(*, attivita(*)), rate(numero, importo, scadenza)')
    .eq('id', iscrizioneId).single();
  if (!i) return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const p = i.persone as any, c = i.percorsi as any;
  const a = c?.attivita as Attivita | null;
  if (!a || !a.firma_richiesta) return null;
  const modello = modelloAttivita(a);
  if (!modello.condizioni.length) return null;
  const rate = ((i.rate ?? []) as { numero: number; importo: number; scadenza: string | null }[]).sort((x, y) => x.numero - y.numero);
  const dati: DatiPresaVisione = {
    nome: p.nome, email: p.email ?? '', telefono: p.telefono,
    percorso: c.nome, edizione: c.edizione ?? '', durata: c.durata ?? '', modalita: c.modalita ?? '',
    totale: Number(i.totale), metodo: i.metodo,
    rate: rate.map((r) => ({ numero: r.numero, importo: Number(r.importo), scadenza: r.scadenza })),
    intestazione: a.doc_sottotitolo,
    ...modello,
  };
  return {
    dati,
    personaId: p.id as string,
    titolo: `${modello.titolo} — ${c.nome}${c.edizione ? ' ' + c.edizione : ''}`,
  };
}
