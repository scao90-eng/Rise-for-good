import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import Flash from '@/components/Flash';
import { BadgeRata } from '@/components/Badge';
import SubmitButton from '@/components/SubmitButton';
import { requireAdmin } from '@/lib/session';
import { euro, data, oggi, addGiorni, METODI, metodoLabel, meseInizio, addMesi, nomeMese } from '@/lib/format';
import { etichettaRata } from '@/lib/rate';
import { RATA_CON_PERSONA, type RataConPersona, percorsoLabel } from '@/lib/queries';
import { codiceFattura } from '@/lib/pdf/fattura';
import { segnaPagata } from '@/lib/actions/rate';

export const metadata = { title: 'Pagamenti' };

const FILTRI = [['scadute', 'Scadute'], ['prossime', 'Prossimi 30 giorni'], ['aperte', 'Tutte da pagare'], ['pagate', 'Pagate per mese']] as const;

export default async function PagamentiPage({ searchParams }: { searchParams: { f?: string; m?: string; ok?: string; error?: string } }) {
  const { supabase } = await requireAdmin();
  const f = searchParams.f ?? 'scadute';
  const today = oggi();
  const mese = /^\d{4}-\d{2}$/.test(searchParams.m ?? '') ? `${searchParams.m}-01` : meseInizio(today);

  let q = supabase.from('rate').select(RATA_CON_PERSONA).neq('iscrizioni.stato', 'ritirata');
  if (f === 'scadute') q = q.is('pagata_il', null).lt('scadenza', today).order('scadenza');
  else if (f === 'prossime') q = q.is('pagata_il', null).gte('scadenza', today).lte('scadenza', addGiorni(today, 30)).order('scadenza');
  else if (f === 'aperte') q = q.is('pagata_il', null).order('scadenza');
  else q = q.gte('pagata_il', mese).lt('pagata_il', addMesi(mese, 1)).order('pagata_il');
  const { data: rows } = await q.limit(1000);
  const rate = (rows ?? []) as unknown as RataConPersona[];
  const totale = rate.reduce((a, r) => a + Number(r.importo), 0);
  const back = `/pagamenti?f=${f}${f === 'pagate' ? `&m=${mese.slice(0, 7)}` : ''}`;

  return (
    <>
      <PageHeader title="Pagamenti" sub={`${rate.length} rate · ${euro(totale)}`} />
      <div className="wrap">
        <Flash searchParams={searchParams} />
        <div className="btns" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
          <div className="tabs" style={{ margin: 0 }}>
            {FILTRI.map(([k, l]) => <Link key={k} className={`tab${f === k ? ' on' : ''}`} href={`/pagamenti?f=${k}`}>{l}</Link>)}
          </div>
          {f === 'pagate' && (
            <div className="btns">
              <Link className="btn sm" href={`/pagamenti?f=pagate&m=${addMesi(mese, -1).slice(0, 7)}`}>‹</Link>
              <b style={{ textTransform: 'capitalize' }}>{nomeMese(mese)}</b>
              <Link className="btn sm" href={`/pagamenti?f=pagate&m=${addMesi(mese, 1).slice(0, 7)}`}>›</Link>
            </div>
          )}
        </div>
        <div className="card tbl-scroll">
          <table className="tbl">
            <thead><tr><th>Studentessa</th><th>Voce</th><th>Scadenza</th><th className="num">Importo</th><th>Stato</th><th>{f === 'pagate' ? 'Pagata / fattura' : 'Registra pagamento'}</th></tr></thead>
            <tbody>
              {rate.map((r) => (
                <tr key={r.id}>
                  <td><Link className="row-link" href={`/studentesse/${r.iscrizioni.persone.id}`}>{r.iscrizioni.persone.nome}</Link><div className="muted" style={{ fontSize: 12 }}>{percorsoLabel(r.iscrizioni.percorsi)}</div></td>
                  <td>{etichettaRata(r.numero)}</td>
                  <td>{data(r.scadenza)}</td>
                  <td className="num">{euro(r.importo)}</td>
                  <td><BadgeRata r={r} /></td>
                  <td>
                    {r.pagata_il ? (
                      <span className="muted">{data(r.pagata_il)} · {metodoLabel(r.metodo)}{r.fatture && !r.fatture.annullata ? <> · <a className="row-link" href={`/api/fatture/${r.fatture.id}`} target="_blank" rel="noreferrer">{codiceFattura(r.fatture)}</a></> : ' · senza fattura'}</span>
                    ) : (
                      <form action={segnaPagata} className="inline-form">
                        <input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
                        <input className="fin sm" type="date" name="pagata_il" defaultValue={today} aria-label="Data pagamento" />
                        <select className="fin sm" name="metodo" defaultValue={r.iscrizioni.metodo} aria-label="Metodo">{METODI.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select>
                        <label className="check" style={{ margin: 0 }}><input type="checkbox" name="fattura" defaultChecked /> fattura</label>
                        <SubmitButton className="btn sm good" pendingText="…">Pagata</SubmitButton>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
              {!rate.length && <tr><td colSpan={6} className="empty">{f === 'scadute' ? 'Nessuna rata scaduta. ✨' : 'Nessuna rata in questa vista.'}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
