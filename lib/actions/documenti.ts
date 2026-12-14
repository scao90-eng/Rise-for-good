'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { requireSession, fail, done } from '@/lib/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { generaPresaVisione, type DatiPresaVisione } from '@/lib/pdf/presaVisione';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

// Rigenera il link di firma con le condizioni aggiornate (es. dopo una modifica del piano rate).
export async function rigeneraPresaVisione(formData: FormData) {
  const { supabase } = await requireSession();
  const iscrizioneId = str(formData, 'iscrizione_id');
  const personaId = str(formData, 'persona_id');
  const back = `/studentesse/${personaId}`;
  const { data: i } = await supabase.from('iscrizioni')
    .select('id, totale, metodo, persone(*), percorsi(*), rate(numero, importo, scadenza)')
    .eq('id', iscrizioneId).single();
  const { data: soc } = await supabase.from('societa').select('intestazione_documenti').eq('id', 1).single();
  if (!i) return fail(back, 'Iscrizione non trovata.');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const p = i.persone as any, c = i.percorsi as any;
  const rate = ((i.rate ?? []) as { numero: number; importo: number; scadenza: string | null }[]).sort((a, b) => a.numero - b.numero);
  const dati: DatiPresaVisione = {
    nome: p.nome, email: p.email ?? '', telefono: p.telefono, percorso: c?.nome ?? '', edizione: c?.edizione ?? '',
    durata: c?.durata ?? '', modalita: c?.modalita ?? '', totale: Number(i.totale), metodo: i.metodo,
    rate: rate.map((r) => ({ numero: r.numero, importo: Number(r.importo), scadenza: r.scadenza })),
    intestazione: soc?.intestazione_documenti ?? '',
  };
  await supabase.from('documenti').update({ stato: 'annullato' })
    .eq('iscrizione_id', iscrizioneId).eq('tipo', 'presa_visione').eq('stato', 'da_firmare');
  const { error } = await supabase.from('documenti').insert({
    tipo: 'presa_visione', titolo: `Presa visione — ${c?.nome ?? ''}${c?.edizione ? ' ' + c.edizione : ''}`,
    persona_id: p.id, iscrizione_id: iscrizioneId, dati,
  });
  if (error) return fail(back, 'Non riesco a creare il nuovo link.');
  revalidatePath('/', 'layout');
  done(back, 'Nuovo link creato con le condizioni aggiornate.');
}

export async function annullaDocumento(formData: FormData) {
  const { supabase } = await requireSession();
  const id = str(formData, 'id');
  const back = str(formData, 'back') || '/documenti';
  const { error } = await supabase.from('documenti').update({ stato: 'annullato' }).eq('id', id).eq('stato', 'da_firmare');
  if (error) fail(back, 'Solo l\'amministrazione può annullare un documento.');
  revalidatePath('/', 'layout');
  done(back, 'Link annullato.');
}

// ---------------------------------------------------------------------
// Firma pubblica (dal link WhatsApp, senza login): server con service role.
// ---------------------------------------------------------------------
export type EsitoFirma = { ok: true; downloadUrl: string | null } | { ok: false; error: string };

export async function firmaDocumento(input: {
  token: string; firma: string; luogo: string; codiceFiscale: string; residenza: string; accetto: boolean;
}): Promise<EsitoFirma> {
  const admin = createAdminClient();
  if (!admin) return { ok: false, error: 'Servizio non configurato. Contatta la scuola.' };
  if (!input.accetto) return { ok: false, error: 'Per firmare devi confermare di aver letto e accettato le condizioni.' };
  if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(input.firma) || input.firma.length > 2_000_000) {
    return { ok: false, error: 'Firma non valida: firma di nuovo nel riquadro.' };
  }
  if (!/^[a-f0-9]{48}$/.test(input.token)) return { ok: false, error: 'Link non valido.' };

  const { data: doc } = await admin.from('documenti').select('*').eq('token', input.token).maybeSingle();
  if (!doc || doc.stato !== 'da_firmare') return { ok: false, error: 'Questo link non è più valido o il documento è già stato firmato.' };

  const firmatoIl = new Date();
  const cf = input.codiceFiscale.trim().slice(0, 60);
  const res = input.residenza.trim().slice(0, 300);
  const pdf = await generaPresaVisione(doc.dati as DatiPresaVisione, {
    firmaDataUrl: input.firma, luogo: input.luogo.trim().slice(0, 120), firmatoIl, codiceFiscale: cf, residenza: res,
  });
  const path = `presa-visione/${doc.id}.pdf`;
  const { error: up } = await admin.storage.from('documenti').upload(path, pdf, { contentType: 'application/pdf', upsert: true });
  if (up) return { ok: false, error: 'Salvataggio del documento non riuscito. Riprova tra poco.' };

  const ip = headers().get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
  const { data: aggiornato } = await admin.from('documenti').update({
    stato: 'firmato', firmato_il: firmatoIl.toISOString(), firma_luogo: input.luogo.trim().slice(0, 120), firma_ip: ip, pdf_path: path,
  }).eq('id', doc.id).eq('stato', 'da_firmare').select('id').maybeSingle();
  if (!aggiornato) return { ok: false, error: 'Il documento risulta già firmato.' };

  // Completa l'anagrafica e attiva l'iscrizione.
  if (doc.persona_id && (cf || res)) {
    const upd: Record<string, string> = {};
    if (cf) upd.codice_fiscale = cf;
    if (res) upd.indirizzo = res;
    await admin.from('persone').update(upd).eq('id', doc.persona_id);
  }
  if (doc.iscrizione_id) {
    await admin.from('iscrizioni').update({ stato: 'attiva' }).eq('id', doc.iscrizione_id).eq('stato', 'da_firmare');
  }
  const { data: signed } = await admin.storage.from('documenti').createSignedUrl(path, 60 * 30, { download: `Presa_visione_LUCE.pdf` });
  return { ok: true, downloadUrl: signed?.signedUrl ?? null };
}
