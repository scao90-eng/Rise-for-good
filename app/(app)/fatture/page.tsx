import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import Flash from '@/components/Flash';
import Badge from '@/components/Badge';
import SubmitButton from '@/components/SubmitButton';
import { requireAdmin } from '@/lib/session';
import { euro, data, oggi, METODI, metodoLabel } from '@/lib/format';
import { codiceFattura } from '@/lib/pdf/fattura';
import { fatturaLibera, annullaFattura } from '@/lib/actions/fatture';
import { CATEGORIE_ENTRATA } from '@/lib/categorie';

export const metadata = { title: 'Fatture' };

export default async function FatturePage({ searchParams }: { searchParams: { anno?: string; a?: string; ok?: string; error?: string } }) {
  const { supabase } = await requireAdmin();
  const annoCorrente = Number(oggi().slice(0, 4));
  const anno = Number(searchParams.anno) || annoCorrente;
  const [{ data: tutte }, { data: soc }, { data: attivita }] = await Promise.all([
    supabase.from('fatture').select('*').eq('anno', anno).order('numero', { ascending: false }),
    supabase.from('societa').select('*').eq('id', 1).single(),
    supabase.from('attivita').select('id, nome, slug').order('ordine'),
  ]);
  const nomeAttivita = new Map((attivita ?? []).map((a) => [a.id, a.nome]));
  const filtro = searchParams.a ?? '';
  const fatture = (tutte ?? []).filter((f) => !filtro || (filtro === 'nessuna' ? !f.attivita_id : f.attivita_id === filtro));
  const perAttivita = (attivita ?? []).map((a) => ({
    ...a, totale: (tutte ?? []).filter((f) => !f.annullata && f.attivita_id === a.id).reduce((x, f) => x + Number(f.totale), 0),
  }));
  const link = (q: Record<string, string | number>) => '/fatture?' + new URLSearchParams(Object.entries({ anno, a: filtro, ...q }).filter(([, v]) => v !== '').map(([k, v]) => [k, String(v)])).toString();
  const valide = fatture.filter((f) => !f.annullata);
  const totale = valide.reduce((a, f) => a + Number(f.totale), 0);
  const imposta = valide.reduce((a, f) => a + Number(f.imposta_importo), 0);

  return (
    <>
      <PageHeader title="Fatture" sub={`${soc?.ragione_sociale ?? ''} · numerazione automatica ${soc?.serie_fattura ?? 'F'}-${anno}/0001…`}>
        <Link className="btn sm" href={link({ anno: anno - 1 })}>‹ {anno - 1}</Link>
        <b>{anno}</b>
        {anno < annoCorrente && <Link className="btn sm" href={link({ anno: anno + 1 })}>{anno + 1} ›</Link>}
        <Link className="btn sm" href={`/conti?anno=${anno}#commercialista`}>⤓ Per il commercialista</Link>
      </PageHeader>
      <div className="wrap">
        <Flash searchParams={searchParams} />
        {!soc?.nif && <div className="banner info">Il NIF della società non è ancora inserito: le fatture riportano «pendiente de asignación». Aggiungilo in <Link href="/impostazioni"><u>Società e team</u></Link>.</div>}
        <div className="grid g4">
          <div className="card kpi gold"><div className="lab">Fatturato {anno}{filtro ? ` · ${nomeAttivita.get(filtro) ?? 'senza attività'}` : ''}</div><div className="val">{euro(totale)}</div><div className="note">{valide.length} fatture valide{imposta > 0 ? ` · di cui ${soc?.imposta_nome || 'imposta'} ${euro(imposta)}` : ''}</div></div>
          {perAttivita.map((a) => (
            <Link key={a.id} href={link({ a: filtro === a.id ? '' : a.id })} className={`card kpi${filtro === a.id ? ' on' : ''}`}>
              <div className="lab">{a.nome}</div><div className="val">{euro(a.totale)}</div><div className="note">{filtro === a.id ? 'filtro attivo · tocca per tutte' : 'tocca per filtrare'}</div>
            </Link>
          ))}
        </div>

        <details className="card card-b more" style={{ marginTop: 18 }}>
          <summary>+ Nuova fattura libera (parcelle direzione commerciale, manuali, sessioni individuali…)</summary>
          <form action={fatturaLibera}>
            <div className="frow r3">
              <div><label className="fld" htmlFor="attivita_id">Attività *</label>
                <select id="attivita_id" name="attivita_id" className="fin" required defaultValue={filtro && filtro !== 'nessuna' ? filtro : ''}>
                  <option value="" disabled>Scegli…</option>
                  {(attivita ?? []).map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
                </select>
              </div>
            </div>
            <div className="frow r3">
              <div><label className="fld" htmlFor="cliente_nome">Cliente *</label><input id="cliente_nome" name="cliente_nome" className="fin" required /></div>
              <div><label className="fld" htmlFor="cliente_nif">NIF / codice fiscale</label><input id="cliente_nif" name="cliente_nif" className="fin" /></div>
              <div><label className="fld" htmlFor="cliente_indirizzo">Indirizzo</label><input id="cliente_indirizzo" name="cliente_indirizzo" className="fin" /></div>
            </div>
            <label className="fld" htmlFor="descrizione">Descrizione (in spagnolo, compare in fattura) *</label>
            <input id="descrizione" name="descrizione" className="fin" placeholder="Es. Honorarios dirección comercial — enero 2027" required />
            <div className="frow r4">
              <div><label className="fld" htmlFor="totale">Totale incassato (€) *</label><input id="totale" name="totale" className="fin" inputMode="decimal" required /></div>
              <div><label className="fld" htmlFor="data">Data fattura</label><input id="data" name="data" type="date" className="fin" defaultValue={oggi()} /></div>
              <div><label className="fld" htmlFor="data_pagamento">Pagata il</label><input id="data_pagamento" name="data_pagamento" type="date" className="fin" defaultValue={oggi()} /></div>
              <div><label className="fld" htmlFor="metodo">Metodo</label><select id="metodo" name="metodo" className="fin" defaultValue="bonifico">{METODI.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></div>
            </div>
            <div className="btns" style={{ marginTop: 12 }}>
              <label className="check" style={{ margin: 0 }}><input type="checkbox" name="registra_entrata" defaultChecked /> registra anche l&apos;entrata nel conto economico come</label>
              <select className="fin sm" name="categoria" defaultValue="direzione" style={{ width: 'auto' }} aria-label="Categoria entrata">
                {Object.entries(CATEGORIE_ENTRATA).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </div>
            <div style={{ marginTop: 14 }}><SubmitButton pendingText="Emetto…">Emetti fattura</SubmitButton></div>
          </form>
        </details>

        <div className="card tbl-scroll" style={{ marginTop: 18 }}>
          <table className="tbl">
            <thead><tr><th>Numero</th><th>Data</th><th>Attività</th><th>Cliente</th><th>Descrizione</th><th>Metodo</th><th className="num">Totale</th><th /></tr></thead>
            <tbody>
              {(fatture ?? []).map((f) => (
                <tr key={f.id} style={f.annullata ? { opacity: 0.55 } : undefined}>
                  <td><a className="row-link" href={`/api/fatture/${f.id}`} target="_blank" rel="noreferrer">{codiceFattura(f)}</a> {f.annullata && <Badge tone="muted">Annullata</Badge>}</td>
                  <td>{data(f.data_emissione)}</td>
                  <td className="muted">{f.attivita_id ? nomeAttivita.get(f.attivita_id) : '—'}</td>
                  <td>{f.persona_id ? <Link className="row-link" href={`/studentesse/${f.persona_id}`}>{f.cliente_nome}</Link> : f.cliente_nome}</td>
                  <td className="muted">{f.descrizione}</td>
                  <td className="muted">{metodoLabel(f.metodo)}</td>
                  <td className="num">{euro(f.totale)}</td>
                  <td>{!f.annullata && (
                    <details className="more"><summary>⋯</summary>
                      <form action={annullaFattura}><input type="hidden" name="id" value={f.id} /><input type="hidden" name="back" value={`/fatture?anno=${anno}`} /><button className="btn sm ghost" type="submit">Annulla fattura</button></form>
                    </details>
                  )}</td>
                </tr>
              ))}
              {!fatture.length && <tr><td colSpan={8} className="empty">Nessuna fattura nel {anno}.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
