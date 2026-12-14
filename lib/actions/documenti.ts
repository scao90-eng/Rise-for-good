'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { requireSession, fail, done } from '@/lib/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { generaPresaVisione, type DatiPresaVisione } from '@/lib/pdf/presaVisione';
import { datiDocumento } from '@/lib/documenti';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

// Rigenera il link di firma con le condizioni aggiornate (es. dopo una modifica del piano rate).
export async function rigeneraPresaVisione(formData: FormData) {
  const { supabase } = await requireSession();
  const iscrizioneId = str(formData, 'iscrizione_id');
  const personaId = str(formData, 'persona_id');
  const back = `/studentesse/${personaId}`;
  const doc = await datiDocumento(supabase, iscrizioneId);
  if (!doc) return fail(back, 'Questa attività non prevede firma, oppure manca il testo delle condizioni (Attività e percorsi).');
  await supabase.from('documenti').update({ stato: 'annullato' })
    .eq('iscrizione_id', iscrizioneId).eq('tipo', 'presa_visione').eq('stato', 'da_firmare');
  const { error } = await supabase.from('documenti').insert({
    tipo: 'presa_visione', titolo: doc.titolo, persona_id: doc.personaId, iscrizione_id: iscrizioneId, dati: doc.dati,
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
  // Solo per i link aperti: i dati li inserisce la persona.
  nome?: string; email?: string; telefono?: string;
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
  let dati = doc.dati as DatiPresaVisione;
  const aperto = !doc.persona_id && dati.aperto;
  if (aperto) {
    const nome = (input.nome ?? '').trim().replace(/\s+/g, ' ').slice(0, 120);
    const email = (input.email ?? '').trim().toLowerCase().slice(0, 200);
    if (!nome || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'Inserisci nome e cognome e un indirizzo email valido.' };
    dati = { ...dati, nome, email, telefono: (input.telefono ?? '').trim().slice(0, 40) || null };
  }
  const pdf = await generaPresaVisione(dati, {
    firmaDataUrl: input.firma, luogo: input.luogo.trim().slice(0, 120), firmatoIl, codiceFiscale: cf, residenza: res,
  });
  const path = `presa-visione/${doc.id}.pdf`;
  const { error: up } = await admin.storage.from('documenti').upload(path, pdf, { contentType: 'application/pdf', upsert: true });
  if (up) return { ok: false, error: 'Salvataggio del documento non riuscito. Riprova tra poco.' };

  const ip = headers().get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
  const { data: aggiornato } = await admin.from('documenti').update({
    stato: 'firmato', firmato_il: firmatoIl.toISOString(), firma_luogo: input.luogo.trim().slice(0, 120), firma_ip: ip, pdf_path: path,
    dati,
  }).eq('id', doc.id).eq('stato', 'da_firmare').select('id').maybeSingle();
  if (!aggiornato) return { ok: false, error: 'Il documento risulta già firmato.' };

  // Link aperto: dalla firma nascono persona (o si riusa quella con la stessa email), iscrizione e rate.
  if (aperto) {
    const { data: esistente } = await admin.from('persone').select('id').eq('email', dati.email).limit(1).maybeSingle();
    let personaId = esistente?.id as string | undefined;
    if (personaId) {
      const upd: Record<string, string> = {};
      if (cf) upd.codice_fiscale = cf;
      if (res) upd.indirizzo = res;
      if (dati.telefono) upd.telefono = dati.telefono;
      if (Object.keys(upd).length) await admin.from('persone').update(upd).eq('id', personaId);
    } else {
      const { data: p } = await admin.from('persone').insert({
        nome: dati.nome, email: dati.email, telefono: dati.telefono, codice_fiscale: cf || null, indirizzo: res || null, creato_da: doc.creato_da,
      }).select('id').single();
      personaId = p?.id;
    }
    if (personaId) {
      const { data: iscr } = await admin.from('iscrizioni').insert({
        persona_id: personaId, percorso_id: aperto.percorso_id, tutor_id: doc.creato_da, totale: dati.totale,
        metodo: dati.metodo, stato: 'attiva', note: dati.metodo_testo ?? null,
      }).select('id').single();
      if (iscr) {
        await admin.from('rate').insert(dati.rate.map((r) => ({ iscrizione_id: iscr.id, numero: r.numero, importo: r.importo, scadenza: r.scadenza })));
      }
      await admin.from('documenti').update({ persona_id: personaId, iscrizione_id: iscr?.id ?? null }).eq('id', doc.id);
    }
  }

  // Completa l'anagrafica e attiva l'iscrizione.
  if (!aperto && doc.persona_id && (cf || res)) {
    const upd: Record<string, string> = {};
    if (cf) upd.codice_fiscale = cf;
    if (res) upd.indirizzo = res;
    await admin.from('persone').update(upd).eq('id', doc.persona_id);
  }
  if (doc.iscrizione_id) {
    await admin.from('iscrizioni').update({ stato: 'attiva' }).eq('id', doc.iscrizione_id).eq('stato', 'da_firmare');
  }
  const { data: signed } = await admin.storage.from('documenti').createSignedUrl(path, 60 * 30, { download: `Presa_visione_${dati.nome.replace(/[^A-Za-z0-9]+/g, '_').slice(0, 40) || 'firmata'}.pdf` });
  return { ok: true, downloadUrl: signed?.signedUrl ?? null };
}
