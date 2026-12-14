import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import Flash from '@/components/Flash';
import CopyLink from '@/components/CopyLink';
import LinkForm from './LinkForm';
import { requireSession } from '@/lib/session';
import { annullaDocumento } from '@/lib/actions/documenti';
import { linkFirma } from '@/lib/queries';
import { euro, data, oggi, metodoLabel } from '@/lib/format';
import type { DatiPresaVisione } from '@/lib/pdf/presaVisione';

export const metadata = { title: 'Link di iscrizione' };

type Doc = { id: string; token: string; stato: string; created_at: string; firmato_il: string | null; persona_id: string | null; dati: DatiPresaVisione };

const riassunto = (d: DatiPresaVisione) => {
  const n = d.rate.filter((r) => r.numero > 0).length;
  return `${d.percorso}${d.edizione ? ' ' + d.edizione : ''} · ${euro(d.totale)} · ${n} ${n === 1 ? 'rata' : 'rate'} · ${d.metodo_testo || metodoLabel(d.metodo)}`;
};

export default async function LinkPage({ searchParams }: { searchParams: { nuovo?: string; ok?: string; error?: string } }) {
  const { supabase } = await requireSession();
  const [{ data: perc }, { data: aperti }, { data: firmati }] = await Promise.all([
    supabase.from('percorsi').select('id, nome, edizione, prezzo_listino, attivita!inner(nome, ordine, attiva, firma_richiesta)')
      .eq('attivo', true).eq('attivita.attiva', true).eq('attivita.firma_richiesta', true)
      .order('data_inizio', { ascending: false, nullsFirst: false }),
    supabase.from('documenti').select('id, token, stato, created_at, firmato_il, persona_id, dati')
      .is('persona_id', null).eq('stato', 'da_firmare').order('created_at', { ascending: false }).limit(200),
    supabase.from('documenti').select('id, token, stato, created_at, firmato_il, persona_id, dati')
      .not('dati->aperto', 'is', null).eq('stato', 'firmato').order('firmato_il', { ascending: false }).limit(30),
  ]);
  const percorsi = (perc ?? []).map((p) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const a = p.attivita as any;
    return { id: p.id, nome: p.nome, edizione: p.edizione, prezzo_listino: p.prezzo_listino, attivita: a?.nome ?? '', ordine: a?.ordine ?? 0 };
  }).sort((x, y) => x.ordine - y.ordine);
  const nuovo = (aperti as Doc[] | null)?.find((d) => d.id === searchParams.nuovo);

  return (
    <>
      <PageHeader title="Link di iscrizione" sub="Prepara le condizioni, genera il link e mandalo: la persona inserisce i suoi dati e firma" />
      <div className="wrap" style={{ maxWidth: 980 }}>
        <Flash searchParams={searchParams} />
        {nuovo && (
          <div className="card card-b" style={{ marginBottom: 18, borderColor: 'var(--gold)' }}>
            <b>Nuovo link{nuovo.dati.nome ? ` per ${nuovo.dati.nome}` : ''}</b>
            <div className="muted" style={{ fontSize: 13, margin: '4px 0 10px' }}>{riassunto(nuovo.dati)}</div>
            <CopyLink url={linkFirma(nuovo.token)} nome={nuovo.dati.nome} cosa="la presa visione e confermare l'iscrizione" />
          </div>
        )}
        {!percorsi.length && <div className="banner info">Non ci sono percorsi con documento da firmare a cui puoi iscrivere: vanno creati in Attività e percorsi.</div>}

        <section className="card">
          <div className="card-h"><h2>Nuovo link</h2></div>
          <LinkForm percorsi={percorsi} oggi={oggi()} />
        </section>

        <div className="sec-label">Link in attesa di firma</div>
        <div className="grid">
          {((aperti ?? []) as Doc[]).map((d) => (
            <div key={d.id} className="card card-b">
              <div className="btns" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <b>{d.dati.nome || 'Link senza nome'}</b>
                  <div className="muted" style={{ fontSize: 13 }}>{riassunto(d.dati)} · creato il {data(d.created_at)}</div>
                  <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{d.dati.rate.map((r) => `${r.numero === 0 ? 'Acconto' : 'Rata ' + r.numero} ${r.scadenza ? data(r.scadenza) : '—'} ${euro(r.importo)}`).join(' · ')}</div>
                </div>
                <form action={annullaDocumento}>
                  <input type="hidden" name="id" value={d.id} /><input type="hidden" name="back" value="/link" />
                  <button className="btn sm ghost" type="submit">Annulla link</button>
                </form>
              </div>
              <div style={{ marginTop: 10 }}><CopyLink url={linkFirma(d.token)} nome={d.dati.nome} cosa="la presa visione e confermare l'iscrizione" /></div>
            </div>
          ))}
          {!aperti?.length && <div className="card card-b empty">Nessun link in attesa.</div>}
        </div>

        <div className="sec-label">Firmati di recente</div>
        <div className="card tbl-scroll">
          <table className="tbl">
            <thead><tr><th>Persona</th><th>Condizioni</th><th>Firmato il</th><th /></tr></thead>
            <tbody>
              {((firmati ?? []) as Doc[]).map((d) => (
                <tr key={d.id}>
                  <td>{d.persona_id ? <Link className="row-link" href={`/studentesse/${d.persona_id}`}>{d.dati.nome}</Link> : d.dati.nome}<div className="muted" style={{ fontSize: 12 }}>{d.dati.email}</div></td>
                  <td className="muted">{riassunto(d.dati)}</td>
                  <td>{d.firmato_il ? data(d.firmato_il) : '—'}</td>
                  <td><a className="btn sm" href={`/api/documenti/${d.id}`} target="_blank" rel="noreferrer">PDF</a></td>
                </tr>
              ))}
              {!firmati?.length && <tr><td colSpan={4} className="empty">Ancora nessun modulo firmato da link.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
