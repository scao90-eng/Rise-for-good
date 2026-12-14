import PageHeader from '@/components/PageHeader';
import Flash from '@/components/Flash';
import Badge from '@/components/Badge';
import SubmitButton from '@/components/SubmitButton';
import { requireAdmin } from '@/lib/session';
import { euro, data } from '@/lib/format';
import { salvaPercorso } from '@/lib/actions/impostazioni';

export const metadata = { title: 'Percorsi' };

type P = { id?: string; nome?: string; edizione?: string; data_inizio?: string | null; durata?: string; modalita?: string; prezzo_listino?: number | null; attivo?: boolean };

function FormPercorso({ p }: { p: P }) {
  return (
    <form action={salvaPercorso}>
      {p.id && <input type="hidden" name="id" value={p.id} />}
      <div className="frow r3">
        <div><label className="fld">Nome del percorso *</label><input name="nome" className="fin" defaultValue={p.nome ?? ''} required placeholder="Formazione LUCE Danza Somatica e Terapeutica©" /></div>
        <div><label className="fld">Edizione (come appare nel documento)</label><input name="edizione" className="fin" defaultValue={p.edizione ?? ''} placeholder="Marzo 2027" /></div>
        <div><label className="fld">Data di inizio</label><input name="data_inizio" type="date" className="fin" defaultValue={p.data_inizio ?? ''} /></div>
      </div>
      <div className="frow r3">
        <div><label className="fld">Durata</label><input name="durata" className="fin" defaultValue={p.durata ?? ''} placeholder="8 mesi" /></div>
        <div><label className="fld">Prezzo di listino (€)</label><input name="prezzo_listino" className="fin" inputMode="decimal" defaultValue={p.prezzo_listino ?? ''} /></div>
        <div><label className="check" style={{ marginTop: 34 }}><input type="checkbox" name="attivo" defaultChecked={p.attivo ?? true} /> Iscrizioni aperte</label></div>
      </div>
      <label className="fld">Modalità di erogazione</label>
      <input name="modalita" className="fin" defaultValue={p.modalita ?? ''} placeholder="Online Live + Accesso alle Registrazioni…" />
      <div style={{ marginTop: 14 }}><SubmitButton pendingText="Salvo…">{p.id ? 'Salva modifiche' : 'Crea percorso'}</SubmitButton></div>
    </form>
  );
}

export default async function PercorsiPage({ searchParams }: { searchParams: { ok?: string; error?: string } }) {
  const { supabase } = await requireAdmin();
  const { data: percorsi } = await supabase.from('percorsi').select('*').order('data_inizio', { ascending: false, nullsFirst: false });
  return (
    <>
      <PageHeader title="Percorsi" sub="Edizioni e corsi: compaiono nella nuova iscrizione e nella presa visione" />
      <div className="wrap" style={{ maxWidth: 1000 }}>
        <Flash searchParams={searchParams} />
        <details className="card card-b more" open={!percorsi?.length}>
          <summary>+ Nuovo percorso / edizione</summary>
          <FormPercorso p={{ nome: 'Formazione LUCE Danza Somatica e Terapeutica©', durata: '8 mesi', modalita: 'Online Live + Accesso alle Registrazioni, alle dispense e al materiale extra nel corso degli 8 mesi della formazione.' }} />
        </details>
        <div className="grid" style={{ marginTop: 16 }}>
          {(percorsi ?? []).map((p) => (
            <details key={p.id} className="card card-b more">
              <summary style={{ color: 'var(--ink-1)' }}>
                <span className="btns">
                  <b style={{ fontSize: 15 }}>{p.nome}</b>
                  {p.edizione && <span className="muted">{p.edizione}</span>}
                  {p.attivo ? <Badge tone="good">Iscrizioni aperte</Badge> : <Badge tone="muted">Chiuso</Badge>}
                  <span className="muted">{p.data_inizio ? `dal ${data(p.data_inizio)}` : ''}{p.prezzo_listino ? ` · ${euro(p.prezzo_listino)}` : ''}</span>
                </span>
              </summary>
              <FormPercorso p={p} />
            </details>
          ))}
        </div>
      </div>
    </>
  );
}
