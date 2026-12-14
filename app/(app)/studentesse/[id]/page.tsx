import Link from 'next/link';
import { notFound } from 'next/navigation';
import PageHeader from '@/components/PageHeader';
import Flash from '@/components/Flash';
import CopyLink from '@/components/CopyLink';
import SubmitButton from '@/components/SubmitButton';
import { BadgeRata, BadgeDoc, BadgeIscrizione } from '@/components/Badge';
import { requireSession } from '@/lib/session';
import { euro, data, oggi, METODI, metodoLabel } from '@/lib/format';
import { etichettaRata, riepilogo, type Rata } from '@/lib/rate';
import { linkFirma, percorsoLabel } from '@/lib/queries';
import { codiceFattura } from '@/lib/pdf/fattura';
import { aggiornaPersona, cambiaStatoIscrizione } from '@/lib/actions/studentesse';
import { segnaPagata, annullaPagamento, modificaRata, aggiungiRata, eliminaRata } from '@/lib/actions/rate';
import { fatturaDaRata } from '@/lib/actions/fatture';
import { rigeneraPresaVisione, annullaDocumento } from '@/lib/actions/documenti';

type RataRow = Rata & { fatture: { id: string; serie: string; anno: number; numero: number; annullata: boolean } | null };
type Iscr = {
  id: string; totale: number; metodo: string; stato: string; note: string | null; created_at: string;
  percorsi: { nome: string; edizione: string } | null; rate: RataRow[];
  documenti: { id: string; titolo: string; stato: string; token: string; firmato_il: string | null; created_at: string; pdf_path: string | null }[];
};

export default async function SchedaPage({ params, searchParams }: { params: { id: string }; searchParams: { ok?: string; error?: string } }) {
  const { supabase, isAdmin } = await requireSession();
  const { data: p } = await supabase.from('persone')
    .select('*, iscrizioni(id, totale, metodo, stato, note, created_at, percorsi(nome, edizione), rate(*, fatture(id, serie, anno, numero, annullata)), documenti(id, titolo, stato, token, firmato_il, created_at, pdf_path))')
    .eq('id', params.id).maybeSingle();
  if (!p) notFound();
  const { data: soc } = isAdmin ? await supabase.from('societa').select('fatturazione_dal').eq('id', 1).single() : { data: null };
  const fatturazioneDal = soc?.fatturazione_dal ?? '2027-01-01';

  const iscrizioni = ((p.iscrizioni ?? []) as Iscr[]).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const today = oggi();
  const tot = riepilogo(iscrizioni.filter((i) => i.stato !== 'ritirata').flatMap((i) => i.rate), today);
  const back = `/studentesse/${p.id}`;
  const initials = p.nome.split(' ').map((x: string) => x[0]).join('').slice(0, 2).toUpperCase();

  return (
    <>
      <PageHeader title={p.nome} sub={[p.email, p.telefono].filter(Boolean).join(' · ')}>
        {p.telefono && <a className="btn" href={`https://wa.me/${String(p.telefono).replace(/[^\d]/g, '')}`} target="_blank" rel="noreferrer">WhatsApp</a>}
        <Link className="btn pri" href={`/studentesse/nuova?persona=${p.id}`}>+ Nuova iscrizione</Link>
      </PageHeader>
      <div className="wrap">
        <Flash searchParams={searchParams} />

        <div className="grid g3" style={{ gridTemplateColumns: isAdmin ? '1.2fr 1fr 1fr 1fr' : '1fr' }}>
          <div className="card card-b profile-head">
            <div className="big-av">{initials}</div>
            <div>
              <b style={{ fontSize: 16 }}>{p.nome}</b>
              <div className="muted" style={{ fontSize: 12.5 }}>In archivio dal {data(p.created_at.slice(0, 10))}</div>
            </div>
          </div>
          {isAdmin && <>
            <div className="card kpi good"><div className="lab">Pagato</div><div className="val">{euro(tot.pagato)}</div></div>
            <div className="card kpi"><div className="lab">Ancora da pagare</div><div className="val">{euro(tot.residuo)}</div></div>
            <div className={`card kpi ${tot.scaduto > 0 ? 'crit' : ''}`}><div className="lab">Scaduto</div><div className="val">{euro(tot.scaduto)}</div></div>
          </>}
        </div>

        <div className="sec-label">Iscrizioni</div>
        {!iscrizioni.length && <div className="card empty">Nessuna iscrizione. <Link className="row-link" href={`/studentesse/nuova?persona=${p.id}`}>Creane una</Link>.</div>}
        <div className="grid">
          {iscrizioni.map((i) => {
            const rate = [...i.rate].sort((a, b) => a.numero - b.numero);
            const r = riepilogo(rate, today);
            const perc = r.totale ? Math.round((r.pagato / r.totale) * 100) : 0;
            const docs = [...i.documenti].sort((a, b) => b.created_at.localeCompare(a.created_at));
            return (
              <section key={i.id} className="card">
                <div className="card-h">
                  <h2>{percorsoLabel(i.percorsi)}</h2>
                  <BadgeIscrizione stato={i.stato} />
                  <div className="sp" />
                  <span className="muted">{euro(i.totale)} · {metodoLabel(i.metodo)}</span>
                </div>
                <div className="card-b" style={{ paddingBottom: 6 }}>
                  <div className="progress" title={`${perc}% pagato`}><span style={{ width: `${perc}%` }} /></div>
                  <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>{perc}% pagato · {euro(r.pagato)} su {euro(r.totale)}{i.note ? ` · Nota: ${i.note}` : ''}</div>
                </div>
                <div className="tbl-scroll">
                  <table className="tbl">
                    <thead><tr><th>Voce</th><th>Scadenza</th><th className="num">Importo</th><th>Stato</th><th>Pagata il</th>{isAdmin && <><th>Fattura</th><th>Azioni</th></>}</tr></thead>
                    <tbody>
                      {rate.map((x) => (
                        <tr key={x.id}>
                          <td>{etichettaRata(x.numero)}</td>
                          <td>{data(x.scadenza)}</td>
                          <td className="num">{euro(x.importo)}</td>
                          <td><BadgeRata r={x} /></td>
                          <td className="muted">{x.pagata_il ? `${data(x.pagata_il)} · ${metodoLabel(x.metodo)}` : '—'}</td>
                          {isAdmin && <>
                            <td>
                              {x.fatture && !x.fatture.annullata
                                ? <a className="row-link" href={`/api/fatture/${x.fatture.id}`} target="_blank" rel="noreferrer">{codiceFattura(x.fatture)}</a>
                                : x.pagata_il && x.pagata_il >= fatturazioneDal ? (
                                  <form action={fatturaDaRata}><input type="hidden" name="id" value={x.id} /><input type="hidden" name="back" value={back} /><button className="btn sm" type="submit">Emetti</button></form>
                                ) : <span className="muted">—</span>}
                            </td>
                            <td>
                              {!x.pagata_il ? (
                                <details className="more">
                                  <summary>Registra / modifica</summary>
                                  <form action={segnaPagata} className="inline-form">
                                    <input type="hidden" name="id" value={x.id} /><input type="hidden" name="back" value={back} />
                                    <input className="fin sm" type="date" name="pagata_il" defaultValue={today} aria-label="Data pagamento" />
                                    <select className="fin sm" name="metodo" defaultValue={i.metodo} aria-label="Metodo">{METODI.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select>
                                    <label className="check" style={{ margin: 0 }}><input type="checkbox" name="fattura" defaultChecked /> fattura</label>
                                    <SubmitButton className="btn sm good" pendingText="…">Pagata</SubmitButton>
                                  </form>
                                  <form action={modificaRata} className="inline-form" style={{ marginTop: 8 }}>
                                    <input type="hidden" name="id" value={x.id} /><input type="hidden" name="back" value={back} />
                                    <input className="fin sm" type="date" name="scadenza" defaultValue={x.scadenza ?? ''} aria-label="Nuova scadenza" />
                                    <input className="fin sm" name="importo" defaultValue={String(x.importo)} style={{ width: 90 }} aria-label="Nuovo importo" />
                                    <button className="btn sm" type="submit">Salva</button>
                                  </form>
                                  <form action={eliminaRata} style={{ marginTop: 6 }}>
                                    <input type="hidden" name="id" value={x.id} /><input type="hidden" name="back" value={back} />
                                    <button className="btn sm ghost" type="submit">Elimina rata</button>
                                  </form>
                                </details>
                              ) : (!x.fatture || x.fatture.annullata) ? (
                                <form action={annullaPagamento}><input type="hidden" name="id" value={x.id} /><input type="hidden" name="back" value={back} /><button className="btn sm ghost" type="submit">Annulla pagamento</button></form>
                              ) : null}
                            </td>
                          </>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="card-b" style={{ borderTop: '1px solid var(--line-soft)' }}>
                  {docs.filter((d) => d.stato !== 'annullato').map((d) => (
                    <div key={d.id} style={{ marginBottom: 10 }}>
                      <div className="btns" style={{ marginBottom: 6 }}>
                        <b>{d.titolo}</b><BadgeDoc stato={d.stato} />
                        {d.firmato_il && <span className="muted">firmato il {data(d.firmato_il.slice(0, 10))}</span>}
                        <a className="btn sm" href={`/api/documenti/${d.id}`} target="_blank" rel="noreferrer">{d.stato === 'firmato' ? 'Scarica PDF firmato' : 'Anteprima PDF'}</a>
                      </div>
                      {d.stato === 'da_firmare' && <CopyLink url={linkFirma(d.token)} telefono={p.telefono} nome={p.nome} />}
                    </div>
                  ))}
                  {isAdmin && <div className="btns">
                    <form action={rigeneraPresaVisione}>
                      <input type="hidden" name="iscrizione_id" value={i.id} /><input type="hidden" name="persona_id" value={p.id} />
                      <button className="btn sm" type="submit" title="Crea un nuovo link con il piano rate attuale (il link precedente non firmato viene annullato)">↻ Nuovo link di firma con condizioni aggiornate</button>
                    </form>
                    {docs.filter((d) => d.stato === 'da_firmare').map((d) => (
                      <form key={d.id} action={annullaDocumento}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="back" value={back} /><button className="btn sm ghost" type="submit">Annulla link</button></form>
                    ))}
                    {(
                      <details className="more">
                        <summary>Aggiungi rata · stato iscrizione</summary>
                        <form action={aggiungiRata} className="inline-form">
                          <input type="hidden" name="iscrizione_id" value={i.id} /><input type="hidden" name="back" value={back} />
                          <input className="fin sm" type="date" name="scadenza" aria-label="Scadenza" required />
                          <input className="fin sm" name="importo" placeholder="Importo €" style={{ width: 110 }} aria-label="Importo" required />
                          <button className="btn sm" type="submit">+ Rata</button>
                        </form>
                        <form action={cambiaStatoIscrizione} className="inline-form" style={{ marginTop: 8 }}>
                          <input type="hidden" name="id" value={i.id} /><input type="hidden" name="persona_id" value={p.id} />
                          <select className="fin sm" name="stato" defaultValue={i.stato} aria-label="Stato iscrizione">
                            <option value="da_firmare">In attesa di firma</option><option value="attiva">Attiva</option>
                            <option value="completata">Completata</option><option value="ritirata">Ritirata</option>
                          </select>
                          <button className="btn sm" type="submit">Cambia stato</button>
                        </form>
                      </details>
                    )}
                  </div>}
                </div>
              </section>
            );
          })}
        </div>

        <div className="sec-label">Anagrafica</div>
        <form className="card card-b" action={aggiornaPersona}>
          <input type="hidden" name="id" value={p.id} />
          <div className="frow">
            <div><label className="fld" htmlFor="nome">Nome e cognome</label><input id="nome" name="nome" className="fin" defaultValue={p.nome} required /></div>
            <div><label className="fld" htmlFor="email">Email</label><input id="email" name="email" type="email" className="fin" defaultValue={p.email ?? ''} /></div>
          </div>
          <div className="frow">
            <div><label className="fld" htmlFor="telefono">Telefono</label><input id="telefono" name="telefono" className="fin" defaultValue={p.telefono ?? ''} /></div>
            <div><label className="fld" htmlFor="codice_fiscale">Codice fiscale / NIF</label><input id="codice_fiscale" name="codice_fiscale" className="fin" defaultValue={p.codice_fiscale ?? ''} /></div>
          </div>
          <label className="fld" htmlFor="indirizzo">Indirizzo / residenza (compare in fattura)</label>
          <input id="indirizzo" name="indirizzo" className="fin" defaultValue={p.indirizzo ?? ''} />
          <label className="fld" htmlFor="note">Note</label>
          <textarea id="note" name="note" className="fin" defaultValue={p.note ?? ''} />
          <div style={{ marginTop: 14 }}><SubmitButton pendingText="Salvo…">Salva anagrafica</SubmitButton></div>
        </form>
      </div>
    </>
  );
}
