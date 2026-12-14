'use client';

import { useMemo, useState } from 'react';
import SubmitButton from '@/components/SubmitButton';
import { creaLinkIscrizione } from '@/lib/actions/inviti';
import { METODI, euro, addMesi, parseImporto } from '@/lib/format';

type Percorso = { id: string; nome: string; edizione: string; prezzo_listino: number | null; attivita: string };
type Riga = { scadenza: string; importo: string };

// Come sul vecchio Editor presa visione: numero rate, metodo (anche misto) e scadenze
// composte a mano, una riga per mese con data e importo liberi.
export default function LinkForm({ percorsi, oggi }: { percorsi: Percorso[]; oggi: string }) {
  const [percorsoId, setPercorsoId] = useState(percorsi[0]?.id ?? '');
  const [totale, setTotale] = useState(percorsi[0]?.prezzo_listino ? String(percorsi[0].prezzo_listino) : '');
  const [tipologia, setTipologia] = useState('bonifico');
  const [righe, setRighe] = useState<Riga[]>([{ scadenza: '', importo: '' }]);
  const misto = tipologia === 'misto';

  const setNumero = (v: string) => {
    const n = Math.max(1, Math.min(24, parseInt(v) || 1));
    setRighe((prev) => {
      const next = prev.slice(0, n);
      while (next.length < n) next.push({ scadenza: '', importo: '' });
      return next;
    });
  };
  const aggiorna = (i: number, k: keyof Riga, v: string) => setRighe((prev) => prev.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  // Aiuto facoltativo: date mese per mese dalla prima, importo restante diviso in parti uguali.
  const riempi = () => {
    const tot = parseImporto(totale);
    const primo = righe[0].scadenza || oggi;
    setRighe((prev) => {
      const fisso = misto ? parseImporto(prev[0].importo) || 0 : 0;
      const da = misto ? 1 : 0;
      const n = prev.length - da;
      const resto = Math.max(0, (tot || 0) - fisso);
      const quota = n > 0 ? Math.floor((resto / n) * 100) / 100 : 0;
      return prev.map((r, i) => {
        const scadenza = addMesi(primo, i);
        if (i < da) return { ...r, scadenza };
        const ultima = i === prev.length - 1;
        const importo = ultima ? Math.round((resto - quota * (n - 1)) * 100) / 100 : quota;
        return { scadenza, importo: tot ? String(importo).replace('.', ',') : r.importo };
      });
    });
  };

  const somma = useMemo(() => righe.reduce((a, r) => a + (parseImporto(r.importo) || 0), 0), [righe]);
  const tot = parseImporto(totale) || 0;
  const diff = Math.round((tot - somma) * 100) / 100;

  return (
    <form action={creaLinkIscrizione} className="card-b">
      <div className="frow">
        <div>
          <label className="fld" htmlFor="percorso_id">Percorso *</label>
          <select id="percorso_id" name="percorso_id" className="fin" value={percorsoId} required
            onChange={(e) => { setPercorsoId(e.target.value); const p = percorsi.find((x) => x.id === e.target.value); if (p?.prezzo_listino) setTotale(String(p.prezzo_listino)); }}>
            {Array.from(new Set(percorsi.map((p) => p.attivita))).map((a) => (
              <optgroup key={a} label={a}>
                {percorsi.filter((p) => p.attivita === a).map((p) => <option key={p.id} value={p.id}>{p.nome}{p.edizione ? ` · ${p.edizione}` : ''}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
        <div><label className="fld" htmlFor="nome">Nome partecipante (facoltativo)</label><input id="nome" name="nome" className="fin" placeholder="Maria Rossi" /></div>
      </div>
      <div className="frow r3">
        <div><label className="fld" htmlFor="totale">Totale percorso (€) *</label><input id="totale" name="totale" className="fin" inputMode="decimal" value={totale} onChange={(e) => setTotale(e.target.value)} required /></div>
        <div><label className="fld" htmlFor="n_rate">Numero rate</label><input id="n_rate" type="number" min={1} max={24} className="fin" value={righe.length} onChange={(e) => setNumero(e.target.value)} /></div>
        <div>
          <label className="fld" htmlFor="tipologia">Tipologia di pagamento</label>
          <select id="tipologia" name="tipologia" className="fin" value={tipologia} onChange={(e) => setTipologia(e.target.value)}>
            {METODI.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            <option value="misto">Misto (acconto + rate)</option>
          </select>
        </div>
      </div>
      {misto && (
        <div className="frow">
          <div><label className="fld" htmlFor="metodo_acconto">Metodo dell&apos;acconto</label>
            <select id="metodo_acconto" name="metodo_acconto" className="fin" defaultValue="bonifico">{METODI.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></div>
          <div><label className="fld" htmlFor="metodo_rate">Metodo delle rate successive</label>
            <select id="metodo_rate" name="metodo_rate" className="fin" defaultValue="klarna">{METODI.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></div>
        </div>
      )}

      <div className="btns" style={{ justifyContent: 'space-between', marginTop: 16 }}>
        <label className="fld" style={{ margin: 0 }}>Scadenze delle rate</label>
        <button type="button" className="btn sm ghost" onClick={riempi} title="Date mese per mese dalla prima, importo diviso in parti uguali">Riempi mesi in automatico</button>
      </div>
      <div className="scadenze">
        {righe.map((r, i) => (
          <div key={i} className="scad-row">
            <span className="scad-lab">{misto && i === 0 ? 'Acconto' : `Rata ${misto ? i : i + 1}`}</span>
            <input type="date" className="fin" value={r.scadenza} onChange={(e) => aggiorna(i, 'scadenza', e.target.value)} aria-label={`Data ${i + 1}`} />
            <input className="fin" inputMode="decimal" placeholder="€ importo" value={r.importo} onChange={(e) => aggiorna(i, 'importo', e.target.value)} aria-label={`Importo ${i + 1}`} />
          </div>
        ))}
      </div>
      <p className={`hint${tot && Math.abs(diff) > 0.009 ? ' warn' : ''}`}>
        Somma delle scadenze: <b>{euro(somma)}</b>
        {tot > 0 && (Math.abs(diff) > 0.009 ? ` · ${diff > 0 ? 'mancano' : 'eccedono'} ${euro(Math.abs(diff))} rispetto al totale` : ' · torna con il totale ✓')}
      </p>
      <input type="hidden" name="scadenze_json" value={JSON.stringify(righe)} />
      <div style={{ marginTop: 14 }}><SubmitButton pendingText="Creo il link…">Crea link di iscrizione</SubmitButton></div>
    </form>
  );
}
