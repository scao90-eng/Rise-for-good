'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin, fail, done } from '@/lib/session';
import { parseImporto, oggi } from '@/lib/format';
import { etichettaRata } from '@/lib/rate';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

// Fattura per una rata già pagata (es. pagamenti registrati prima, o fattura dimenticata).
export async function fatturaDaRata(formData: FormData) {
  const { supabase } = await requireAdmin();
  const id = str(formData, 'id');
  const back = str(formData, 'back') || '/fatture';
  const { data: r } = await supabase.from('rate')
    .select('id, numero, importo, pagata_il, metodo, iscrizioni(metodo, persone(id, nome, codice_fiscale, indirizzo), percorsi(nome, edizione))')
    .eq('id', id).single();
  if (!r?.pagata_il) return fail(back, 'La rata non risulta pagata.');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const i = r.iscrizioni as any;
  const { error } = await supabase.rpc('emetti_fattura', {
    p_cliente_nome: i?.persone?.nome ?? '',
    p_descrizione: `${i?.percorsi ? `${i.percorsi.nome}${i.percorsi.edizione ? ' — ' + i.percorsi.edizione : ''}` : 'Formación'} · ${etichettaRata(r.numero)}`,
    p_totale: Number(r.importo), p_data: oggi(), p_persona_id: i?.persone?.id ?? null, p_rata_id: r.id,
    p_cliente_nif: i?.persone?.codice_fiscale ?? null, p_cliente_indirizzo: i?.persone?.indirizzo ?? null,
    p_metodo: r.metodo ?? i?.metodo ?? null, p_data_pagamento: r.pagata_il,
  });
  if (error) return fail(back, 'Fattura non emessa: ' + error.message);
  revalidatePath('/', 'layout');
  done(back, 'Fattura emessa.');
}

// Fattura libera (manuali, sessioni individuali, altre entrate).
export async function fatturaLibera(formData: FormData) {
  const { supabase } = await requireAdmin();
  const back = '/fatture';
  const totale = parseImporto(formData.get('totale'));
  const cliente = str(formData, 'cliente_nome');
  const descrizione = str(formData, 'descrizione');
  if (!cliente || !descrizione || !(totale > 0)) fail(back, 'Cliente, descrizione e importo sono obbligatori.');
  const dataPag = str(formData, 'data_pagamento') || null;
  const { error } = await supabase.rpc('emetti_fattura', {
    p_cliente_nome: cliente, p_descrizione: descrizione, p_totale: totale,
    p_data: str(formData, 'data') || oggi(), p_persona_id: str(formData, 'persona_id') || null, p_rata_id: null,
    p_cliente_nif: str(formData, 'cliente_nif') || null, p_cliente_indirizzo: str(formData, 'cliente_indirizzo') || null,
    p_metodo: str(formData, 'metodo') || null, p_data_pagamento: dataPag,
    p_attivita_id: str(formData, 'attivita_id') || null,
  });
  if (error) return fail(back, 'Fattura non emessa: ' + error.message);
  // Registra anche l'entrata nei conti, se richiesto.
  if (formData.get('registra_entrata') === 'on') {
    await supabase.from('movimenti').insert({
      tipo: 'entrata', categoria: str(formData, 'categoria') || 'altro', descrizione: `${descrizione} — ${cliente}`,
      importo: totale, data: dataPag || oggi(), metodo: str(formData, 'metodo') || null,
      attivita_id: str(formData, 'attivita_id') || null,
    });
  }
  revalidatePath('/', 'layout');
  done(back, 'Fattura emessa.');
}

// Le fatture non si cancellano (numerazione senza buchi): si annullano.
export async function annullaFattura(formData: FormData) {
  const { supabase } = await requireAdmin();
  const id = str(formData, 'id');
  const back = str(formData, 'back') || '/fatture';
  const { error } = await supabase.from('fatture').update({ annullata: true, rata_id: null }).eq('id', id);
  if (error) fail(back, 'Annullamento non riuscito.');
  revalidatePath('/', 'layout');
  done(back, 'Fattura annullata. Se serve, emetti una nuova fattura corretta.');
}
