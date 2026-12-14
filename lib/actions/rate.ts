'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin, fail, done } from '@/lib/session';
import { parseImporto, oggi } from '@/lib/format';
import { etichettaRata } from '@/lib/rate';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

// Segna una rata come pagata e, se richiesto, emette subito la fattura.
export async function segnaPagata(formData: FormData) {
  const { supabase } = await requireAdmin();
  const id = str(formData, 'id');
  const back = str(formData, 'back') || '/pagamenti';
  const dataPag = str(formData, 'pagata_il') || oggi();
  const metodo = str(formData, 'metodo') || null;

  const { data: rata, error } = await supabase.from('rate').update({ pagata_il: dataPag, metodo })
    .eq('id', id).is('pagata_il', null)
    .select('id, numero, importo, metodo, iscrizione_id, iscrizioni(metodo, persona_id, persone(id, nome, codice_fiscale, indirizzo), percorsi(nome, edizione))')
    .single();
  if (error || !rata) return fail(back, 'Rata non trovata o già pagata.');

  const { data: soc } = await supabase.from('societa').select('fatturazione_dal').eq('id', 1).single();
  const fatturabile = dataPag >= (soc?.fatturazione_dal ?? '2027-01-01');
  if (formData.get('fattura') === 'on' && !fatturabile) {
    revalidatePath('/', 'layout');
    return done(back, 'Pagamento registrato. Nessuna fattura: è un pagamento precedente all\'avvio della società.');
  }
  if (formData.get('fattura') === 'on') {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const i = rata.iscrizioni as any;
    const persona = i?.persone;
    const percorso = i?.percorsi;
    const { error: ef } = await supabase.rpc('emetti_fattura', {
      p_cliente_nome: persona?.nome ?? '',
      p_descrizione: `${percorso ? `${percorso.nome}${percorso.edizione ? ' — ' + percorso.edizione : ''}` : 'Formación'} · ${etichettaRata(rata.numero)}`,
      p_totale: Number(rata.importo),
      p_data: oggi(),
      p_persona_id: persona?.id ?? null,
      p_rata_id: rata.id,
      p_cliente_nif: persona?.codice_fiscale ?? null,
      p_cliente_indirizzo: persona?.indirizzo ?? null,
      p_metodo: metodo ?? i?.metodo ?? null,
      p_data_pagamento: dataPag,
    });
    if (ef) return fail(back, 'Pagamento registrato, ma la fattura non è stata emessa: ' + ef.message);
  }
  revalidatePath('/', 'layout');
  done(back, formData.get('fattura') === 'on' ? 'Pagamento registrato e fattura emessa.' : 'Pagamento registrato.');
}

export async function annullaPagamento(formData: FormData) {
  const { supabase } = await requireAdmin();
  const id = str(formData, 'id');
  const back = str(formData, 'back') || '/pagamenti';
  const { data: f } = await supabase.from('fatture').select('id').eq('rata_id', id).eq('annullata', false).maybeSingle();
  if (f) return fail(back, 'Questa rata ha già una fattura: annulla prima la fattura.');
  await supabase.from('rate').update({ pagata_il: null }).eq('id', id);
  revalidatePath('/', 'layout');
  done(back, 'Pagamento annullato.');
}

export async function modificaRata(formData: FormData) {
  const { supabase } = await requireAdmin();
  const id = str(formData, 'id');
  const back = str(formData, 'back') || '/pagamenti';
  const importo = parseImporto(formData.get('importo'));
  const scadenza = str(formData, 'scadenza') || null;
  if (!(importo >= 0)) fail(back, 'Importo non valido.');
  const { error } = await supabase.from('rate').update({ importo, scadenza, note: str(formData, 'note') || null }).eq('id', id);
  if (error) fail(back, 'Modifica non riuscita.');
  revalidatePath('/', 'layout');
  done(back, 'Rata aggiornata.');
}

export async function aggiungiRata(formData: FormData) {
  const { supabase } = await requireAdmin();
  const iscrizioneId = str(formData, 'iscrizione_id');
  const back = str(formData, 'back') || '/pagamenti';
  const importo = parseImporto(formData.get('importo'));
  const scadenza = str(formData, 'scadenza');
  if (!(importo > 0) || !scadenza) fail(back, 'Indica importo e scadenza della nuova rata.');
  const { data: max } = await supabase.from('rate').select('numero').eq('iscrizione_id', iscrizioneId).order('numero', { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from('rate').insert({ iscrizione_id: iscrizioneId, numero: (max?.numero ?? 0) + 1, importo, scadenza });
  if (error) fail(back, 'Non riesco ad aggiungere la rata.');
  revalidatePath('/', 'layout');
  done(back, 'Rata aggiunta.');
}

export async function eliminaRata(formData: FormData) {
  const { supabase } = await requireAdmin();
  const id = str(formData, 'id');
  const back = str(formData, 'back') || '/pagamenti';
  const { error } = await supabase.from('rate').delete().eq('id', id).is('pagata_il', null);
  if (error) fail(back, 'Non riesco a eliminare la rata.');
  revalidatePath('/', 'layout');
  done(back, 'Rata eliminata.');
}
