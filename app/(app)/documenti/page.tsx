import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import Flash from '@/components/Flash';
import CopyLink from '@/components/CopyLink';
import { BadgeDoc } from '@/components/Badge';
import { requireSession } from '@/lib/session';
import { data } from '@/lib/format';
import { linkFirma } from '@/lib/queries';
import { annullaDocumento } from '@/lib/actions/documenti';

export const metadata = { title: 'Documenti e firme' };

const FILTRI = [['da_firmare', 'Da firmare'], ['firmato', 'Firmati'], ['tutti', 'Tutti']] as const;

export default async function DocumentiPage({ searchParams }: { searchParams: { f?: string; ok?: string; error?: string } }) {
  const { supabase, isAdmin } = await requireSession();
  const f = searchParams.f ?? 'da_firmare';
  let q = supabase.from('documenti').select('id, titolo, stato, token, created_at, firmato_il, firma_luogo, persone(id, nome, telefono)').order('created_at', { ascending: false });
  if (f !== 'tutti') q = q.eq('stato', f);
  const { data: docs } = await q.limit(500);

  return (
    <>
      <PageHeader title="Documenti e firme" sub="Prese visione inviate, firmate e in attesa">
        <Link className="btn pri" href="/studentesse/nuova">+ Nuova iscrizione</Link>
      </PageHeader>
      <div className="wrap">
        <Flash searchParams={searchParams} />
        <div className="tabs">{FILTRI.map(([k, l]) => <Link key={k} className={`tab${f === k ? ' on' : ''}`} href={`/documenti?f=${k}`}>{l}</Link>)}</div>
        <div className="card tbl-scroll">
          <table className="tbl">
            <thead><tr><th>Persona</th><th>Documento</th><th>Stato</th><th>Data</th><th style={{ minWidth: 360 }}>Link / PDF</th></tr></thead>
            <tbody>
              {(docs ?? []).map((d) => {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const p = d.persone as any;
                return (
                  <tr key={d.id}>
                    <td>{p ? <Link className="row-link" href={`/studentesse/${p.id}`}>{p.nome}</Link> : <Link className="row-link" href="/link">Link aperto (dati da compilare)</Link>}</td>
                    <td>{d.titolo}</td>
                    <td><BadgeDoc stato={d.stato} /></td>
                    <td className="muted">{d.firmato_il ? `firmato ${data(d.firmato_il.slice(0, 10))}${d.firma_luogo ? ' · ' + d.firma_luogo : ''}` : `creato ${data(d.created_at.slice(0, 10))}`}</td>
                    <td>
                      {d.stato === 'da_firmare' ? (
                        <div className="btns">
                          <div style={{ flex: 1, minWidth: 260 }}><CopyLink url={linkFirma(d.token)} telefono={p?.telefono} nome={p?.nome} /></div>
                          {isAdmin && <form action={annullaDocumento}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="back" value="/documenti" /><button className="btn sm ghost" type="submit">Annulla</button></form>}
                        </div>
                      ) : (
                        <a className="btn sm" href={`/api/documenti/${d.id}`} target="_blank" rel="noreferrer">{d.stato === 'firmato' ? 'Scarica PDF firmato' : 'Anteprima'}</a>
                      )}
                    </td>
                  </tr>
                );
              })}
              {!docs?.length && <tr><td colSpan={5} className="empty">Nessun documento in questa vista.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="hint" style={{ marginTop: 12 }}>
          Liberatorie foto/video, NDA tutor e accordi facilitatrici restano per ora sul vecchio strumento (documentiluce): li portiamo qui nella fase 2.
        </p>
      </div>
    </>
  );
}
