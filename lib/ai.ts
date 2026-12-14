import Anthropic from '@anthropic-ai/sdk';
import type { SupabaseClient } from '@supabase/supabase-js';
import { oggi, addGiorni, commissione, metodoLabel } from '@/lib/format';
import { etichettaRata } from '@/lib/rate';
import { categoriaLabel } from '@/lib/categorie';

export const AI_MODEL = 'claude-opus-5-5';
export const aiConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY);

export const SYSTEM = `Sei l'assistente amministrativo di RISE FOR GOOD S.L. (Ceuta, Spagna), la società che gestisce più attività:
LUCE Danza Somatica e Terapeutica (la scuola di Marta Schiabel), il Bootcamp "Forza per il bene" e la direzione commerciale
(parcelle fatturate a mano). Rispondi sempre in italiano, in modo chiaro e cordiale.

Ricevi un'istantanea aggiornata dei dati del gestionale: iscritti, iscrizioni (con la loro attività), rate (pagate, scadute, future),
fatture e movimenti (altre entrate, spese, dividendi), ognuno con la sua attività. Usa SOLO questi dati: se un dato manca, dillo e spiega dove
inserirlo nel gestionale. Non inventare numeri.

Come rispondere:
- Importi in euro con formato italiano (es. 1.250,00 €), date in formato italiano.
- Per calcoli e proiezioni mostra i passaggi in modo sintetico.
- Le commissioni stimate sono: Stripe 4%, PayPal 2,9%, Klarna 5,9%, bonifico e contanti 0%.
- I dividendi non sono spese: sono distribuzione di utile ai soci.
- Quando ha senso, distingui i numeri per attività (LUCE, Bootcamp, Direzione commerciale); le spese "generale" sono di tutta la società.
- Le fatture non hanno imposta (vendite quasi tutte fuori Ceuta), salvo diversa indicazione nei dati.
- Su imposte, IPSI, Sociedad, Verifactu o adempimenti fiscali dai indicazioni generali e ricorda di confermare con il gestor.
- Se ti chiedono un messaggio da mandare a un'iscritta o un iscritto (es. sollecito di una rata), scrivilo gentile e breve, pronto da incollare su WhatsApp.`;

// Istantanea dei dati in testo compatto: va nel prompt come contesto.
export async function contestoDati(supabase: SupabaseClient): Promise<string> {
  const today = oggi();
  const anno = today.slice(0, 4);
  const [{ data: iscr }, { data: mov }, { data: fatt }, { data: soc }] = await Promise.all([
    supabase.from('iscrizioni').select('stato, totale, metodo, created_at, persone(nome, telefono), percorsi(nome, edizione, attivita(nome)), rate(numero, importo, scadenza, pagata_il, metodo)').limit(2000),
    supabase.from('movimenti').select('tipo, categoria, descrizione, importo, data, attivita(nome)').gte('data', `${Number(anno) - 1}-01-01`).order('data'),
    supabase.from('fatture').select('serie, anno, numero, data_emissione, cliente_nome, totale, annullata, attivita(nome)').gte('anno', Number(anno) - 1).order('data_emissione'),
    supabase.from('societa').select('ragione_sociale, nif, imposta_nome, imposta_aliquota').eq('id', 1).single(),
  ]);

  const righe: string[] = [];
  righe.push(`OGGI: ${today}`);
  righe.push(`SOCIETÀ: ${soc?.ragione_sociale} · NIF ${soc?.nif || 'non ancora inserito'} · imposta in fattura ${soc?.imposta_nome} ${soc?.imposta_aliquota}%`);
  righe.push('');
  righe.push('ISCRIZIONI (persona | attività | percorso | stato | totale | metodo) e relative rate (voce, importo, scadenza, stato):');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const i of (iscr ?? []) as any[]) {
    const p = i.persone, c = i.percorsi;
    righe.push(`- ${p?.nome ?? '?'} | ${c?.attivita?.nome ?? '?'} | ${c ? `${c.nome} ${c.edizione}`.trim() : '?'} | ${i.stato} | ${Number(i.totale).toFixed(2)} | ${metodoLabel(i.metodo)}`);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const r of [...(i.rate ?? [])].sort((a: any, b: any) => a.numero - b.numero)) {
      const stato = r.pagata_il ? `pagata ${r.pagata_il} (${metodoLabel(r.metodo)}, commissione stimata ${commissione(r.metodo, Number(r.importo)).toFixed(2)})`
        : r.scadenza && r.scadenza < today ? 'SCADUTA non pagata'
        : r.scadenza && r.scadenza <= addGiorni(today, 30) ? 'in scadenza (30 gg)' : 'da pagare';
      righe.push(`    · ${etichettaRata(r.numero)} ${Number(r.importo).toFixed(2)} scad. ${r.scadenza ?? '—'} → ${stato}`);
    }
  }
  righe.push('');
  righe.push('MOVIMENTI (data | tipo | attività | categoria | descrizione | importo):');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const m of (mov ?? []) as any[]) righe.push(`- ${m.data} | ${m.tipo} | ${m.attivita?.nome ?? 'generale'} | ${categoriaLabel(m.tipo, m.categoria)} | ${m.descrizione} | ${Number(m.importo).toFixed(2)}`);
  righe.push('');
  righe.push('FATTURE (numero | data | attività | cliente | totale):');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const f of (fatt ?? []) as any[]) righe.push(`- ${f.serie}-${f.anno}/${String(f.numero).padStart(4, '0')} | ${f.data_emissione} | ${f.attivita?.nome ?? '—'} | ${f.cliente_nome} | ${Number(f.totale).toFixed(2)}${f.annullata ? ' (ANNULLATA)' : ''}`);
  return righe.join('\n');
}

export async function chiediAClaude(contesto: string, messaggi: { role: 'user' | 'assistant'; content: string }[]): Promise<string> {
  const client = new Anthropic();
  const res = await client.beta.messages.create({
    model: AI_MODEL,
    max_tokens: 16000,
    // Se il modello declina la richiesta, l'API la ripete su un modello di riserva.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium' },
    system: [
      { type: 'text', text: SYSTEM },
      // I dati sono lunghi e uguali tra una domanda e l'altra: li mettiamo in cache.
      { type: 'text', text: `DATI DEL GESTIONALE:\n${contesto}`, cache_control: { type: 'ephemeral' } },
    ],
    messages: messaggi.map((m) => ({ role: m.role, content: m.content })),
  });
  if (res.stop_reason === 'refusal') return 'Non posso rispondere a questa richiesta. Prova a riformularla.';
  const testo = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n').trim();
  return res.stop_reason === 'max_tokens' ? `${testo}\n\n(Risposta interrotta perché troppo lunga: chiedimi di continuare.)` : testo;
}
