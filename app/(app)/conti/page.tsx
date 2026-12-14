import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import Flash from '@/components/Flash';
import SubmitButton from '@/components/SubmitButton';
import { requireAdmin } from '@/lib/session';
import { euro, data, oggi, METODI, commissione, nomeMese } from '@/lib/format';
import { CATEGORIE_SPESA, CATEGORIE_ENTRATA, categoriaLabel } from '@/lib/categorie';
import { aggiungiMovimento, eliminaMovimento } from '@/lib/actions/conti';

export const metadata = { title: 'Conto economico' };

export default async function ContiPage({ searchParams }: { searchParams: { anno?: string; ok?: string; error?: string } }) {
  const { supabase } = await requireAdmin();
  const annoCorrente = Number(oggi().slice(0, 4));
  const anno = Number(searchParams.anno) || annoCorrente;
  const da = `${anno}-01-01`, a = `${anno + 1}-01-01`;
  const [{ data: rate }, { data: mov }] = await Promise.all([
    supabase.from('rate').select('importo, pagata_il, metodo').gte('pagata_il', da).lt('pagata_il', a),
    supabase.from('movimenti').select('*').gte('data', da).lt('data', a).order('data', { ascending: false }),
  ]);

  const mesi = Array.from({ length: 12 }, (_, i) => ({ k: `${anno}-${String(i + 1).padStart(2, '0')}`, entrate: 0, uscite: 0 }));
  const idx = (d: string) => Number(d.slice(5, 7)) - 1;
  let rateIncassate = 0, commissioni = 0, altreEntrate = 0, spese = 0, dividendi = 0;
  const perCategoria: Record<string, number> = {};
  for (const r of rate ?? []) {
    const imp = Number(r.importo), c = commissione(r.metodo, imp);
    rateIncassate += imp; commissioni += c;
    mesi[idx(r.pagata_il!)].entrate += imp; mesi[idx(r.pagata_il!)].uscite += c;
  }
  for (const m of mov ?? []) {
    const imp = Number(m.importo);
    if (m.tipo === 'entrata') { altreEntrate += imp; mesi[idx(m.data)].entrate += imp; }
    else if (m.tipo === 'spesa') { spese += imp; mesi[idx(m.data)].uscite += imp; perCategoria[m.categoria] = (perCategoria[m.categoria] ?? 0) + imp; }
    else dividendi += imp;
  }
  const entrate = rateIncassate + altreEntrate;
  const margine = entrate - spese - commissioni;
  const max = Math.max(1, ...mesi.map((m) => Math.max(m.entrate, m.uscite)));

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
            <div style={{ marginTop: 14 }}><SubmitButton pendingText="Salvo…">Registra</SubmitButton></div>
          </form>
        </section>

        <div className="sec-label">Movimenti {anno}</div>
        <div className="card tbl-scroll">
          <table className="tbl">
            <thead><tr><th>Data</th><th>Tipo</th><th>Categoria</th><th>Descrizione</th><th className="num">Importo</th><th /></tr></thead>
            <tbody>
              {(mov ?? []).map((m) => (
                <tr key={m.id}>
                  <td>{data(m.data)}</td>
                  <td><span className={`badge ${m.tipo === 'entrata' ? 'good' : m.tipo === 'spesa' ? 'muted' : 'gold'}`}>{m.tipo === 'entrata' ? 'Entrata' : m.tipo === 'spesa' ? 'Spesa' : 'Dividendo'}</span></td>
                  <td className="muted">{categoriaLabel(m.tipo, m.categoria)}</td>
                  <td>{m.descrizione}</td>
                  <td className="num">{m.tipo === 'entrata' ? '+' : '−'}{euro(m.importo)}</td>
                  <td><form action={eliminaMovimento}><input type="hidden" name="id" value={m.id} /><button className="btn sm ghost" type="submit" aria-label="Elimina movimento">✕</button></form></td>
                </tr>
              ))}
              {!mov?.length && <tr><td colSpan={6} className="empty">Nessun movimento registrato nel {anno}. Le rate pagate sono già contate nelle entrate.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
