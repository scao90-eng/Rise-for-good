#!/usr/bin/env node
// Importa studentesse e rate dal vecchio "Luce Dance Hub" (danza-flow-tracker)
// nel nuovo gestionale.
//
// Uso (prima prova a vuoto, poi davvero):
//   OLD_SUPABASE_URL=https://xxxx.supabase.co OLD_SERVICE_KEY=... \
//   NEW_SUPABASE_URL=https://yyyy.supabase.co NEW_SERVICE_KEY=... \
//   PERCORSO_ID=<uuid del percorso a cui collegarle, facoltativo> \
//   node scripts/import-legacy.mjs            # prova: mostra cosa farebbe
//   node scripts/import-legacy.mjs --scrivi   # importa davvero
//
// Cosa NON importa, di proposito:
// - le fatture vecchie: le ha emesse Marta come autonoma, non la società;
//   restano nel vecchio strumento / archivio PDF;
// - le spese personali;
// - le studentesse il cui nome esiste già nel nuovo gestionale (nessun doppione).

import { createClient } from '@supabase/supabase-js';

const scrivi = process.argv.includes('--scrivi');
const need = (k) => {
  const v = process.env[k];
  if (!v) { console.error(`Manca la variabile ${k}`); process.exit(1); }
  return v;
};

const opts = { auth: { autoRefreshToken: false, persistSession: false } };
const old = createClient(need('OLD_SUPABASE_URL'), need('OLD_SERVICE_KEY'), opts);
const nuovo = createClient(need('NEW_SUPABASE_URL'), need('NEW_SERVICE_KEY'), opts);
const percorsoId = process.env.PERCORSO_ID || null;

const METODI = new Set(['bonifico', 'stripe', 'paypal', 'klarna', 'contanti']);
const metodo = (m) => (METODI.has(m) ? m : 'bonifico');
const num = (v) => Math.round(Number(v || 0) * 100) / 100;
const giorno = (ts) => (ts ? String(ts).slice(0, 10) : null);

async function tutte(client, tabella) {
  const out = [];
  for (let da = 0; ; da += 1000) {
    const { data, error } = await client.from(tabella).select('*').range(da, da + 999);
    if (error) throw new Error(`${tabella}: ${error.message}`);
    out.push(...data);
    if (data.length < 1000) return out;
  }
}

function pianoDa(studente, personalizzate) {
  if (studente.has_custom_agreement && personalizzate.length) {
    return personalizzate
      .sort((a, b) => a.installment_number - b.installment_number)
      .map((r) => ({
        numero: r.installment_number,
        importo: num(r.amount),
        scadenza: r.date,
        pagata_il: r.is_paid ? r.date || giorno(r.created_at) : null,
        metodo: metodo(r.payment_method),
      }));
  }
  const m = metodo(studente.payment_method);
  const piano = [];
  if (num(studente.enrollment_paid) > 0) {
    const d = giorno(studente.created_at);
    piano.push({ numero: 0, importo: num(studente.enrollment_paid), scadenza: d, pagata_il: d, metodo: m });
  }
  for (const n of [2, 3]) {
    const importo = num(studente[`rate${n}_amount`]);
    if (importo <= 0) continue;
    const scadenza = studente[`rate${n}_date`];
    piano.push({
      numero: n - 1,
      importo,
      scadenza,
      pagata_il: studente[`rate${n}_paid`] ? scadenza || giorno(studente.updated_at) : null,
      metodo: m,
    });
  }
  return piano;
}

const studenti = await tutte(old, 'students');
const personalizzate = await tutte(old, 'student_custom_installments');
const esistenti = new Set((await tutte(nuovo, 'persone')).map((p) => p.nome.trim().toLowerCase()));

let importate = 0, saltate = 0;
for (const s of studenti) {
  const nome = s.full_name.trim();
  if (esistenti.has(nome.toLowerCase())) { saltate++; console.log(`= già presente: ${nome}`); continue; }

  const piano = pianoDa(s, personalizzate.filter((r) => r.student_id === s.id));
  const totale = num(piano.reduce((t, r) => t + r.importo, 0));
  const tuttoPagato = piano.length > 0 && piano.every((r) => r.pagata_il);
  console.log(`+ ${nome}: ${piano.length} rate, totale ${totale} €${tuttoPagato ? ' (saldata)' : ''}`);
  importate++;
  if (!scrivi) continue;

  const { data: persona, error: e1 } = await nuovo.from('persone')
    .insert({ nome, telefono: s.phone || null, indirizzo: s.address || null, note: 'Importata dal vecchio gestionale', creato_da: null })
    .select('id').single();
  if (e1) throw new Error(`${nome}: ${e1.message}`);
  const { data: iscr, error: e2 } = await nuovo.from('iscrizioni')
    .insert({
      persona_id: persona.id,
      percorso_id: percorsoId,
      tutor_id: null,
      totale,
      metodo: metodo(s.payment_method),
      stato: tuttoPagato ? 'completata' : 'attiva', // la presa visione l'avevano già firmata
      note: s.needs_manual ? 'Nel vecchio gestionale: manuale da inviare' : null,
      created_at: s.created_at,
    })
    .select('id').single();
  if (e2) throw new Error(`${nome}: ${e2.message}`);
  if (piano.length) {
    const { error: e3 } = await nuovo.from('rate').insert(piano.map((r) => ({ ...r, iscrizione_id: iscr.id })));
    if (e3) throw new Error(`${nome}: ${e3.message}`);
  }
}

console.log(`\n${importate} da importare, ${saltate} già presenti.`);
console.log(scrivi ? 'Import completato.' : 'Era una prova: rilancia con --scrivi per importare davvero.');
