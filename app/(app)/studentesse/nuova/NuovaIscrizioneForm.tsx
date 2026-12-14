'use client';

import { useMemo, useState } from 'react';
import SubmitButton from '@/components/SubmitButton';
import { creaIscrizione } from '@/lib/actions/studentesse';
import { generaPiano, etichettaRata } from '@/lib/rate';
import { METODI, euro, parseImporto, addMesi } from '@/lib/format';

type Percorso = { id: string; nome: string; edizione: string; prezzo_listino: number | null; attivita: string };
type Persona = { id: string; nome: string; email: string | null };
type RigaPiano = { numero: number; importo: number; scadenza: string };

export default function NuovaIscrizioneForm({ percorsi, persone, personaIniziale, oggi }: { percorsi: Percorso[]; persone: Persona[]; personaIniziale: string; oggi: string }) {
  const [esistente, setEsistente] = useState(!!personaIniziale);
  const [personaId, setPersonaId] = useState(personaIniziale);
  const [cerca, setCerca] = useState('');
  const [percorsoId, setPercorsoId] = useState(percorsi[0]?.id ?? '');
  const [totale, setTotale] = useState(percorsi[0]?.prezzo_listino ? String(percorsi[0].prezzo_listino) : '');
  const [acconto, setAcconto] = useState('');
  const [nRate, setNRate] = useState('3');
  const [prima, setPrima] = useState(addMesi(oggi, 1));
  const [manuale, setManuale] = useState<RigaPiano[] | null>(null);

  const auto = useMemo(() => {
    const t = parseImporto(totale);
    if (!(t > 0)) return [];
    return generaPiano({ totale: t, acconto: parseImporto(acconto) || 0, nRate: Number(nRate) || 0, primaScadenza: prima || oggi, dataAcconto: oggi });
  }, [totale, acconto, nRate, prima, oggi]);
  const piano = manuale ?? auto;
  const somma = Math.round(piano.reduce((a, r) => a + (Number(r.importo) || 0), 0) * 100) / 100;
  const t = parseImporto(totale);
  const quadra = t > 0 && Math.abs(somma - t) < 0.01;

  const trovate = cerca.length >= 2 ? persone.filter((p) => `${p.nome} ${p.email ?? ''}`.toLowerCase().includes(cerca.toLowerCase())).slice(0, 8) : [];
  const scelta = persone.find((p) => p.id === personaId);

  const editRiga = (i: number, patch: Partial<RigaPiano>) => {
    const base = [...piano];
    base[i] = { ...base[i], ...patch };
    setManuale(base);
  };

  return (
    <form action={creaIscrizione} className="grid" style={{ gap: 18 }}>
      <section className="card">
        <div className="card-h"><h2>1 · Persona</h2><div className="sp" />
          <div className="tabs" style={{ margin: 0 }}>
            <button type="button" className={`tab${!esistente ? ' on' : ''}`} onClick={() => { setEsistente(false); setPersonaId(''); }}>Nuova</button>
            <button type="button" className={`tab${esistente ? ' on' : ''}`} onClick={() => setEsistente(true)}>Già in archivio</button>
          </div>
        </div>
        <div className="card-b">
          {esistente ? (
            <>
              <input type="hidden" name="persona_id" value={personaId} />
              {scelta ? (
                <div className="btns"><b>{scelta.nome}</b><span className="muted">{scelta.email}</span><button type="button" className="btn sm" onClick={() => setPersonaId('')}>Cambia</button></div>
              ) : (
                <>
                  <label className="fld" htmlFor="cerca">Cerca per nome o email</label>
                  <input id="cerca" className="fin" value={cerca} onChange={(e) => setCerca(e.target.value)} placeholder="Scrivi almeno 2 lettere…" autoComplete="off" />
                  {trovate.length > 0 && (
                    <ul className="list card" style={{ marginTop: 8 }}>
                      {trovate.map((p) => (
                        <li key={p.id}><div className="who"><b>{p.nome}</b><small>{p.email}</small></div><button type="button" className="btn sm" onClick={() => setPersonaId(p.id)}>Scegli</button></li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </>
          ) : (
            <>
              <div className="frow">
                <div><label className="fld" htmlFor="nome">Nome e cognome *</label><input id="nome" name="nome" className="fin" required /></div>
                <div><label className="fld" htmlFor="email">Email *</label><input id="email" name="email" type="email" className="fin" required /></div>
              </div>
              <div className="frow">
                <div><label className="fld" htmlFor="telefono">Telefono (per WhatsApp)</label><input id="telefono" name="telefono" className="fin" placeholder="+39 …" /></div>
                <div><label className="fld" htmlFor="codice_fiscale">Codice fiscale / NIF</label><input id="codice_fiscale" name="codice_fiscale" className="fin" /></div>
              </div>
              <label className="fld" htmlFor="indirizzo">Indirizzo / residenza</label>
              <input id="indirizzo" name="indirizzo" className="fin" />
              <p className="hint">Codice fiscale e residenza li può completare anche lei al momento della firma.</p>
            </>
          )}
        </div>
      </section>

      <section className="card">
        <div className="card-h"><h2>2 · Percorso e pagamento</h2></div>
        <div className="card-b">
          <div className="frow r3">
            <div>
              <label className="fld" htmlFor="percorso_id">Percorso *</label>
              <select id="percorso_id" name="percorso_id" className="fin" value={percorsoId} required
                onChange={(e) => { setPercorsoId(e.target.value); const p = percorsi.find((x) => x.id === e.target.value); if (p?.prezzo_listino) { setTotale(String(p.prezzo_listino)); setManuale(null); } }}>
                {Array.from(new Set(percorsi.map((p) => p.attivita))).map((a) => (
                  <optgroup key={a} label={a}>
                    {percorsi.filter((p) => p.attivita === a).map((p) => <option key={p.id} value={p.id}>{p.nome}{p.edizione ? ` · ${p.edizione}` : ''}</option>)}
                  </optgroup>
                ))}
              </select>
            </div>
            <div><label className="fld" htmlFor="totale">Totale concordato (€) *</label><input id="totale" name="totale" className="fin" inputMode="decimal" value={totale} onChange={(e) => { setTotale(e.target.value); setManuale(null); }} required /></div>
            <div>
              <label className="fld" htmlFor="metodo">Metodo di pagamento</label>
              <select id="metodo" name="metodo" className="fin" defaultValue="bonifico">{METODI.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select>
            </div>
          </div>
          <div className="frow r3">
            <div><label className="fld" htmlFor="acconto">Acconto / iscrizione (€)</label><input id="acconto" name="acconto" className="fin" inputMode="decimal" value={acconto} onChange={(e) => { setAcconto(e.target.value); setManuale(null); }} placeholder="0" /></div>
            <div><label className="fld" htmlFor="n_rate">Numero di rate</label><input id="n_rate" name="n_rate" className="fin" type="number" min={0} max={24} value={nRate} onChange={(e) => { setNRate(e.target.value); setManuale(null); }} /></div>
            <div><label className="fld" htmlFor="prima_scadenza">Prima rata il</label><input id="prima_scadenza" name="prima_scadenza" className="fin" type="date" value={prima} onChange={(e) => { setPrima(e.target.value); setManuale(null); }} /></div>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-h"><h2>3 · Piano rate</h2><div className="sp" />
          {manuale && <button type="button" className="btn sm" onClick={() => setManuale(null)}>Ricalcola automatico</button>}
          <button type="button" className="btn sm" onClick={() => setManuale([...piano, { numero: (piano.at(-1)?.numero ?? 0) + 1, importo: 0, scadenza: addMesi(piano.at(-1)?.scadenza ?? oggi, 1) }])}>+ Rata</button>
        </div>
        <input type="hidden" name="piano_json" value={JSON.stringify(piano)} />
        <table className="tbl">
          <thead><tr><th>Voce</th><th>Scadenza</th><th className="num">Importo (€)</th><th /></tr></thead>
          <tbody>
            {piano.map((r, i) => (
              <tr key={i}>
                <td>{etichettaRata(r.numero)}</td>
                <td><input className="fin sm" type="date" value={r.scadenza} onChange={(e) => editRiga(i, { scadenza: e.target.value })} aria-label="Scadenza" /></td>
                <td className="num"><input className="fin sm" style={{ maxWidth: 120, textAlign: 'right' }} inputMode="decimal" value={String(r.importo)} onChange={(e) => editRiga(i, { importo: parseImporto(e.target.value) || 0 })} aria-label="Importo" /></td>
                <td style={{ width: 40 }}><button type="button" className="btn sm ghost" onClick={() => setManuale(piano.filter((_, j) => j !== i))} aria-label="Elimina rata">✕</button></td>
              </tr>
            ))}
            {!piano.length && <tr><td colSpan={4} className="empty">Inserisci il totale per generare il piano.</td></tr>}
          </tbody>
          <tfoot><tr><td colSpan={2} className="muted" style={{ padding: '10px 14px' }}>Totale piano</td><td className="num" style={{ padding: '10px 14px', fontWeight: 700, color: quadra ? 'var(--good)' : 'var(--crit)' }}>{euro(somma)}</td><td /></tr></tfoot>
        </table>
        {!quadra && t > 0 && <div className="banner err" style={{ margin: 16 }}>Il piano somma {euro(somma)} ma il totale è {euro(t)}: correggi gli importi.</div>}
      </section>

      <section className="card"><div className="card-b">
        <label className="fld" htmlFor="note_iscrizione">Note interne (non compaiono nel documento)</label>
        <textarea id="note_iscrizione" name="note_iscrizione" className="fin" placeholder="Es. sconto concordato, accordi particolari…" />
        <div className="btns" style={{ marginTop: 16 }}>
          <SubmitButton pendingText="Creo iscrizione e link…">Crea iscrizione e link di firma</SubmitButton>
          <span className="hint" style={{ margin: 0 }}>La persona riceverà la presa visione con queste condizioni da firmare online.</span>
        </div>
      </div></section>
    </form>
  );
}
