import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import Flash from '@/components/Flash';
import SubmitButton from '@/components/SubmitButton';
import { requireAdmin } from '@/lib/session';
import { euro, data, oggi, METODI, commissione, nomeMese } from '@/lib/format';
import { CATEGORIE_SPESA, CATEGORIE_ENTRATA, categoriaLabel } from '@/lib/categorie';
import { aggiungiMovimento, eliminaMovimento } from '@/lib/actions/conti';
import AllegaFile from '@/components/AllegaFile';

export const metadata = { title: 'Conto economico' };

export default async function ContiPage({ searchParams }: { searchParams: { anno?: string; ok?: string; error?: string } }) {
  const { supabase } = await requireAdmin();
  const annoCorrente = Number(oggi().slice(0, 4));
  const anno = Number(searchParams.anno) || annoCorrente;
  const da = `${anno}-01-01`, a = `${anno + 1}-01-01`;
  const [{ data: rate }, { data: mov }, { data: attivita }] = await Promise.all([
    supabase.from('rate').select('importo, pagata_il, metodo, iscrizioni(percorsi(attivita_id))').gte('pagata_il', da).lt('pagata_il', a),
    supabase.from('movimenti').select('*').gte('data', da).lt('data', a).order('data', { ascending: false }),
    supabase.from('attivita').select('id, nome').order('ordine'),
  ]);
  const nomeAttivita = new Map((attivita ?? []).map((x) => [x.id, x.nome]));
  // Per attività: entrate (rate + altre entrate), costi diretti (spese e commissioni attribuite).
  const perAtt = new Map<string, { entrate: number; costi: number }>();
  const voce = (id: string | null | undefined) => {
    const k = id ?? '';
    if (!perAtt.has(k)) perAtt.set(k, { entrate: 0, costi: 0 });
    return perAtt.get(k)!;
  };

  const mesi = Array.from({ length: 12 }, (_, i) => ({ k: `${anno}-${String(i + 1).padStart(2, '0')}`, entrate: 0, uscite: 0 }));
  const idx = (d: string) => Number(d.slice(5, 7)) - 1;
  let rateIncassate = 0, commissioni = 0, altreEntrate = 0, spese = 0, dividendi = 0;
  const perCategoria: Record<string, number> = {};
  for (const r of rate ?? []) {
    const imp = Number(r.importo), c = commissione(r.metodo, imp);
    rateIncassate += imp; commissioni += c;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const att = (r.iscrizioni as any)?.percorsi?.attivita_id as string | undefined;
    voce(att).entrate += imp; voce(att).costi += c;
    mesi[idx(r.pagata_il!)].entrate += imp; mesi[idx(r.pagata_il!)].uscite += c;
  }
  for (const m of mov ?? []) {
    const imp = Number(m.importo);
    if (m.tipo === 'entrata') { altreEntrate += imp; mesi[idx(m.data)].entrate += imp; voce(m.attivita_id).entrate += imp; }
    else if (m.tipo === 'spesa') { spese += imp; mesi[idx(m.data)].uscite += imp; perCategoria[m.categoria] = (perCategoria[m.categoria] ?? 0) + imp; voce(m.attivita_id).costi += imp; }
    else dividendi += imp;
  }
  const entrate = rateIncassate + altreEntrate;
  const margine = entrate - spese - commissioni;
  const max = Math.max(1, ...mesi.map((m) => Math.max(m.entrate, m.uscite)));
  const speseSenzaFile = (mov ?? []).filter((m) => m.tipo === 'spesa' && !m.allegato_path).length;
  const periodi = [
    ...[1, 2, 3, 4].map((t) => ({ nome: `${t}º trimestre`, da: `${anno}-${String(t * 3 - 2).padStart(2, '0')}-01`, a: t === 4 ? `${anno + 1}-01-01` : `${anno}-${String(t * 3 + 1).padStart(2, '0')}-01`, file: `${anno}_T${t}` })),
    { nome: `Tutto il ${anno}`, da: `${anno}-01-01`, a: `${anno + 1}-01-01`, file: String(anno) },
  ];

  return (
    <>
      <PageHeader title="Conto economico" sub={`RISE FOR GOOD S.L. · ${anno}`}>
        <Link className="btn sm" href={`/conti?anno=${anno - 1}`}>‹ {anno - 1}</Link>
        <b>{anno}</b>
        {anno < annoCorrente && <Link className="btn sm" href={`/conti?anno=${anno + 1}`}>{anno + 1} ›</Link>}
      </PageHeader>
      <div className="wrap">
        <Flash searchParams={searchParams} />
        <div className="grid g4">
          <div className="card kpi gold"><div className="lab">Entrate</div><div className="val">{euro(entrate)}</div><div className="note">rate {euro(rateIncassate)} · altre {euro(altreEntrate)}</div></div>
          <div className="card kpi"><div className="lab">Spese + commissioni</div><div className="val">{euro(spese + commissioni)}</div><div className="note">commissioni stimate {euro(commissioni)}</div></div>
          <div className={`card kpi ${margine >= 0 ? 'good' : 'crit'}`}><div className="lab">Margine (prima delle imposte)</div><div className="val">{euro(margine)}</div><div className="note">{entrate ? Math.round((margine / entrate) * 100) : 0}% delle entrate</div></div>
          <div className="card kpi"><div className="lab">Dividendi distribuiti</div><div className="val">{euro(dividendi)}</div><div className="note">non sono spese: escono dall&apos;utile</div></div>
        </div>

        <section className="card" style={{ marginTop: 18 }}>
          <div className="card-h"><h2>Per attività</h2><div className="sp" /><span className="muted" style={{ fontSize: 12 }}>costi diretti: spese assegnate all&apos;attività e commissioni sulle sue rate</span></div>
          <div className="tbl-scroll"><table className="tbl">
            <thead><tr><th>Attività</th><th className="num">Entrate</th><th className="num">Costi diretti</th><th className="num">Margine diretto</th></tr></thead>
            <tbody>
              {[...(attivita ?? []).map((x) => x.id), ''].filter((k) => perAtt.has(k)).map((k) => {
                const v = perAtt.get(k)!;
                return (
                  <tr key={k || 'gen'}>
                    <td>{k ? <b>{nomeAttivita.get(k)}</b> : <span className="muted">Generali (tutta la società)</span>}</td>
                    <td className="num">{euro(v.entrate)}</td><td className="num">{euro(v.costi)}</td>
                    <td className="num"><b>{euro(v.entrate - v.costi)}</b></td>
                  </tr>
                );
              })}
              {!perAtt.size && <tr><td colSpan={4} className="empty">Nessun movimento nel {anno}.</td></tr>}
            </tbody>
          </table></div>
        </section>

        <div className="grid g2" style={{ marginTop: 18, gridTemplateColumns: '1.6fr 1fr' }}>
          <section className="card">
            <div className="card-h"><h2>Mese per mese</h2><div className="sp" /><div className="legend"><span><i style={{ background: 'var(--gold)' }} />Entrate</span><span><i style={{ background: '#DCCFBD' }} />Uscite</span></div></div>
            <div className="card-b">
              <div className="bars" role="img" aria-label="Entrate e uscite per mese">
                {mesi.map((m) => (
                  <div className="bar" key={m.k} title={`${nomeMese(m.k + '-01')}: entrate ${euro(m.entrate)}, uscite ${euro(m.uscite)}`}>
                    <div className="stack" style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3 }}>
                      <div className="in" style={{ flex: 1, height: `${(m.entrate / max) * 100}%` }} />
                      <div className="out" style={{ flex: 1, height: `${(m.uscite / max) * 100}%` }} />
                    </div>
                    <small>{data(m.k + '-01', { month: 'short' })}</small>
                  </div>
                ))}
              </div>
            </div>
          </section>
          <section className="card">
            <div className="card-h"><h2>Spese per categoria</h2></div>
            <table className="tbl"><tbody>
              {Object.entries(perCategoria).sort((x, y) => y[1] - x[1]).map(([c, v]) => (
                <tr key={c}><td>{categoriaLabel('spesa', c)}</td><td className="num">{euro(v)}</td></tr>
              ))}
              <tr><td className="muted">Commissioni pagamenti (stima)</td><td className="num">{euro(commissioni)}</td></tr>
            </tbody></table>
          </section>
        </div>

        <section id="commercialista" className="card" style={{ marginTop: 18 }}>
          <div className="card-h"><h2>Per il commercialista</h2></div>
          <div className="card-b">
            <p className="muted" style={{ margin: '0 0 12px' }}>
              Scarica un file .zip con tutte le <b>fatture emesse</b> in PDF, le <b>fatture delle spese</b> che hai caricato
              e gli elenchi in Excel (CSV) da mandare alla gestoría.
            </p>
            <div className="periodi">
              {periodi.map((p) => (
                <a key={p.file} className="btn sm" href={`/api/commercialista?da=${p.da}&a=${p.a}&nome=${p.file}`} download>⤓ {p.nome}</a>
              ))}
            </div>
            {speseSenzaFile > 0 && <p className="hint warn" style={{ marginTop: 10 }}>{speseSenzaFile} {speseSenzaFile === 1 ? 'spesa' : 'spese'} del {anno} senza fattura allegata: puoi aggiungerla dall&apos;elenco qui sotto con «+ Allega».</p>}
          </div>
        </section>

        <section className="card" style={{ marginTop: 18 }}>
          <div className="card-h"><h2>Registra un movimento</h2></div>
          <form className="card-b" action={aggiungiMovimento}>
            <div className="frow r4">
              <div><label className="fld" htmlFor="tipo">Tipo</label>
                <select id="tipo" name="tipo" className="fin" defaultValue="spesa">
                  <option value="spesa">Spesa</option><option value="entrata">Entrata (non da rate)</option><option value="dividendo">Dividendo ai soci</option>
                </select></div>
              <div><label className="fld" htmlFor="categoria">Categoria</label>
                <select id="categoria" name="categoria" className="fin" defaultValue="altro">
                  <optgroup label="Spese">{Object.entries(CATEGORIE_SPESA).map(([k, v]) => <option key={'s' + k} value={k}>{v}</option>)}</optgroup>
                  <optgroup label="Entrate">{Object.entries(CATEGORIE_ENTRATA).filter(([k]) => k !== 'altro').map(([k, v]) => <option key={'e' + k} value={k}>{v}</option>)}</optgroup>
                  <optgroup label="Dividendi"><option value="dividendo">Dividendi soci</option></optgroup>
                </select></div>
              <div><label className="fld" htmlFor="importo">Importo (€)</label><input id="importo" name="importo" className="fin" inputMode="decimal" required /></div>
              <div><label className="fld" htmlFor="data">Data</label><input id="data" name="data" type="date" className="fin" defaultValue={oggi()} /></div>
            </div>
            <div className="frow" style={{ gridTemplateColumns: '3fr 1fr' }}>
              <div><label className="fld" htmlFor="descrizione">Descrizione</label><input id="descrizione" name="descrizione" className="fin" required placeholder="Es. Meta Ads gennaio, gestoría trimestre…" /></div>
              <div><label className="fld" htmlFor="metodo">Metodo</label><select id="metodo" name="metodo" className="fin" defaultValue="bonifico">{METODI.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></div>
            </div>
            <div className="frow r3">
              <div><label className="fld" htmlFor="m_attivita">Attività</label>
                <select id="m_attivita" name="attivita_id" className="fin" defaultValue="">
                  <option value="">Generale (tutta la società)</option>
                  {(attivita ?? []).map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
                </select></div>
              <div><label className="fld" htmlFor="fornitore">Fornitore</label><input id="fornitore" name="fornitore" className="fin" placeholder="Es. Meta Platforms, Gestoría…" /></div>
              <div><label className="fld" htmlFor="numero_documento">N. fattura del fornitore</label><input id="numero_documento" name="numero_documento" className="fin" /></div>
            </div>
            <label className="fld" htmlFor="allegato">Fattura della spesa (PDF o foto, max 4 MB)</label>
            <input id="allegato" name="allegato" type="file" className="fin" accept="application/pdf,image/*" />
            <div style={{ marginTop: 14 }}><SubmitButton pendingText="Salvo…">Registra</SubmitButton></div>
          </form>
        </section>

        <div className="sec-label">Movimenti {anno}</div>
        <div className="card tbl-scroll">
          <table className="tbl">
            <thead><tr><th>Data</th><th>Tipo</th><th>Attività</th><th>Categoria</th><th>Descrizione</th><th className="num">Importo</th><th>Fattura</th><th /></tr></thead>
            <tbody>
              {(mov ?? []).map((m) => (
                <tr key={m.id}>
                  <td>{data(m.data)}</td>
                  <td><span className={`badge ${m.tipo === 'entrata' ? 'good' : m.tipo === 'spesa' ? 'muted' : 'gold'}`}>{m.tipo === 'entrata' ? 'Entrata' : m.tipo === 'spesa' ? 'Spesa' : 'Dividendo'}</span></td>
                  <td className="muted">{m.attivita_id ? nomeAttivita.get(m.attivita_id) : 'Generale'}</td>
                  <td className="muted">{categoriaLabel(m.tipo, m.categoria)}</td>
                  <td>{m.descrizione}{(m.fornitore || m.numero_documento) && <div className="muted" style={{ fontSize: 12 }}>{[m.fornitore, m.numero_documento && `n. ${m.numero_documento}`].filter(Boolean).join(' · ')}</div>}</td>
                  <td className="num">{m.tipo === 'entrata' ? '+' : '−'}{euro(m.importo)}</td>
                  <td>{m.allegato_path
                    ? <a className="btn sm ghost" href={`/api/spese/${m.id}`} target="_blank" rel="noreferrer" title={m.allegato_nome ?? ''}>📎 Apri</a>
                    : m.tipo === 'spesa' ? <AllegaFile id={m.id} anno={anno} /> : <span className="muted">—</span>}</td>
                  <td><form action={eliminaMovimento}><input type="hidden" name="id" value={m.id} /><button className="btn sm ghost" type="submit" aria-label="Elimina movimento">✕</button></form></td>
                </tr>
              ))}
              {!mov?.length && <tr><td colSpan={8} className="empty">Nessun movimento registrato nel {anno}. Le rate pagate sono già contate nelle entrate.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
