import PageHeader from '@/components/PageHeader';
import Flash from '@/components/Flash';
import Badge from '@/components/Badge';
import SubmitButton from '@/components/SubmitButton';
import { requireAdmin } from '@/lib/session';
import { euro, data } from '@/lib/format';
import { salvaPercorso, salvaAttivita } from '@/lib/actions/impostazioni';
import type { Attivita } from '@/lib/documenti';

export const metadata = { title: 'Attività e percorsi' };

type P = { id?: string; attivita_id?: string; nome?: string; edizione?: string; data_inizio?: string | null; durata?: string; modalita?: string; prezzo_listino?: number | null; attivo?: boolean };

function FormPercorso({ p, attivita }: { p: P; attivita: Attivita[] }) {
  return (
    <form action={salvaPercorso}>
      {p.id && <input type="hidden" name="id" value={p.id} />}
      <div className="frow r3">
        <div><label className="fld">Nome del percorso *</label><input name="nome" className="fin" defaultValue={p.nome ?? ''} required /></div>
        <div><label className="fld">Edizione (come appare nel documento)</label><input name="edizione" className="fin" defaultValue={p.edizione ?? ''} placeholder="Marzo 2027" /></div>
        <div><label className="fld">Data di inizio</label><input name="data_inizio" type="date" className="fin" defaultValue={p.data_inizio ?? ''} /></div>
      </div>
      <div className="frow r3">
        <div><label className="fld">Durata</label><input name="durata" className="fin" defaultValue={p.durata ?? ''} placeholder="8 mesi" /></div>
        <div><label className="fld">Prezzo di listino (€)</label><input name="prezzo_listino" className="fin" inputMode="decimal" defaultValue={p.prezzo_listino ?? ''} /></div>
        <div>
          <label className="fld">Attività</label>
          <select name="attivita_id" className="fin" defaultValue={p.attivita_id}>
            {attivita.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
          </select>
        </div>
      </div>
      <label className="fld">Modalità di erogazione</label>
      <input name="modalita" className="fin" defaultValue={p.modalita ?? ''} placeholder="Online Live + Accesso alle Registrazioni…" />
      <label className="check"><input type="checkbox" name="attivo" defaultChecked={p.attivo ?? true} /> Iscrizioni aperte</label>
      <div style={{ marginTop: 14 }}><SubmitButton pendingText="Salvo…">{p.id ? 'Salva modifiche' : 'Crea percorso'}</SubmitButton></div>
    </form>
  );
}

function FormAttivita({ a }: { a?: Attivita }) {
  const luce = a?.slug === 'luce';
  return (
    <form action={salvaAttivita}>
      {a && <input type="hidden" name="id" value={a.id} />}
      <div className="frow">
        <div><label className="fld">Nome dell&apos;attività *</label><input name="nome" className="fin" defaultValue={a?.nome ?? ''} required /></div>
        <div className="checks" style={{ alignSelf: 'end' }}>
          <label className="check"><input type="checkbox" name="ha_iscrizioni" defaultChecked={a?.ha_iscrizioni ?? true} /> Ha iscritti e rate</label>
          <label className="check"><input type="checkbox" name="firma_richiesta" defaultChecked={a?.firma_richiesta ?? true} /> Documento da firmare all&apos;iscrizione</label>
          {a && <label className="check"><input type="checkbox" name="attiva" defaultChecked={a.attiva} /> Attiva</label>}
        </div>
      </div>
      <div className="frow">
        <div><label className="fld">Titolo del documento</label><input name="doc_titolo" className="fin" defaultValue={a?.doc_titolo ?? 'Presa visione e conferma iscrizione'} /></div>
        <div><label className="fld">Riga sotto il titolo</label><input name="doc_sottotitolo" className="fin" defaultValue={a?.doc_sottotitolo ?? ''} placeholder="es. Bootcamp Forza per il bene" /></div>
      </div>
      <label className="fld">Condizioni da accettare</label>
      <textarea name="doc_testo" className="fin" rows={10} defaultValue={a?.doc_testo ?? ''}
        placeholder={luce ? 'Vuoto = testo standard LUCE (13 condizioni + nota di riservatezza). Incolla qui un testo solo se volete sostituirlo.' : 'Incolla qui il testo delle condizioni. Lascia una riga vuota tra un paragrafo e l\'altro; un paragrafo che inizia con "# " diventa un titoletto.'} />
      <p className="hint">Riepilogo del percorso, piano rate, consenso privacy e firma vengono aggiunti in automatico. Le modifiche valgono per i nuovi link: i documenti già creati o firmati restano com&apos;erano.</p>
      <div style={{ marginTop: 12 }}><SubmitButton pendingText="Salvo…">{a ? 'Salva attività' : 'Crea attività'}</SubmitButton></div>
    </form>
  );
}

export default async function PercorsiPage({ searchParams }: { searchParams: { ok?: string; error?: string } }) {
  const { supabase } = await requireAdmin();
  const [{ data: att }, { data: percorsi }] = await Promise.all([
    supabase.from('attivita').select('*').order('ordine'),
    supabase.from('percorsi').select('*').order('data_inizio', { ascending: false, nullsFirst: false }),
  ]);
  const attivita = (att ?? []) as Attivita[];
  const perIscrizioni = attivita.filter((a) => a.ha_iscrizioni);
  return (
    <>
      <PageHeader title="Attività e percorsi" sub="LUCE, Bootcamp e le altre attività della società: percorsi, documento da firmare e iscrizioni" />
      <div className="wrap" style={{ maxWidth: 1000 }}>
        <Flash searchParams={searchParams} />
        {attivita.map((a) => {
          const suoi = (percorsi ?? []).filter((p) => p.attivita_id === a.id);
          const senzaTesto = a.firma_richiesta && !a.doc_testo && a.slug !== 'luce';
          return (
            <section key={a.id} className="card" style={{ marginBottom: 18 }}>
              <div className="card-h">
                <h2>{a.nome}</h2>
                <span className="btns">
                  {!a.attiva && <Badge tone="muted">Non attiva</Badge>}
                  {!a.ha_iscrizioni ? <Badge tone="muted">Solo fatture libere</Badge> : a.firma_richiesta ? <Badge tone="gold">Con firma</Badge> : <Badge tone="muted">Senza firma</Badge>}
                  {senzaTesto && <Badge tone="warn">Manca il testo da firmare</Badge>}
                </span>
              </div>
              <div className="card-b">
                <details className="more">
                  <summary>{a.ha_iscrizioni ? 'Impostazioni e documento da firmare' : 'Impostazioni'}</summary>
                  <FormAttivita a={a} />
                </details>
                {a.ha_iscrizioni && <>
                  {suoi.map((p) => (
                    <details key={p.id} className="more" style={{ borderTop: '1px solid var(--line-soft)', paddingTop: 10, marginTop: 10 }}>
                      <summary style={{ color: 'var(--ink-1)' }}>
                        <span className="btns">
                          <b style={{ fontSize: 15 }}>{p.nome}</b>
                          {p.edizione && <span className="muted">{p.edizione}</span>}
                          {p.attivo ? <Badge tone="good">Iscrizioni aperte</Badge> : <Badge tone="muted">Chiuso</Badge>}
                          <span className="muted">{p.data_inizio ? `dal ${data(p.data_inizio)}` : ''}{p.prezzo_listino ? ` · ${euro(p.prezzo_listino)}` : ''}</span>
                        </span>
                      </summary>
                      <FormPercorso p={p} attivita={perIscrizioni} />
                    </details>
                  ))}
                  <details className="more" style={{ borderTop: '1px solid var(--line-soft)', paddingTop: 10, marginTop: 10 }} open={!suoi.length}>
                    <summary>+ Nuovo percorso {a.nome}</summary>
                    <FormPercorso p={{ attivita_id: a.id, ...(a.slug === 'luce' ? { nome: 'Formazione LUCE Danza Somatica e Terapeutica©', durata: '8 mesi', modalita: 'Online Live + Accesso alle Registrazioni, alle dispense e al materiale extra nel corso degli 8 mesi della formazione.' } : {}) }} attivita={perIscrizioni} />
                  </details>
                </>}
              </div>
            </section>
          );
        })}
        <details className="card card-b more">
          <summary>+ Nuova attività</summary>
          <FormAttivita />
        </details>
      </div>
    </>
  );
}
