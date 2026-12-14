'use client';

import { useRef, useState } from 'react';

type Msg = { role: 'user' | 'assistant'; content: string };

const SUGGERIMENTI = [
  'Chi è in ritardo con i pagamenti e di quanto?',
  'Quanto incassiamo nei prossimi 3 mesi?',
  'Scrivi un sollecito gentile per le rate scadute',
  'Com\'è andato il margine questo mese rispetto al mese scorso?',
  'Quanto abbiamo perso in commissioni quest\'anno?',
];

export default function Chat() {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [testo, setTesto] = useState('');
  const [loading, setLoading] = useState(false);
  const [errore, setErrore] = useState('');
  const fine = useRef<HTMLDivElement>(null);

  async function invia(domanda: string) {
    const q = domanda.trim();
    if (!q || loading) return;
    const nuovi: Msg[] = [...msgs, { role: 'user', content: q }];
    setMsgs(nuovi); setTesto(''); setErrore(''); setLoading(true);
    try {
      const res = await fetch('/api/assistente', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: nuovi }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Errore');
      setMsgs([...nuovi, { role: 'assistant', content: json.risposta }]);
    } catch (e) {
      setErrore(e instanceof Error ? e.message : 'Errore');
      setMsgs(msgs);
      setTesto(q);
    } finally {
      setLoading(false);
      setTimeout(() => fine.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    }
  }

  return (
    <div className="chat">
      {!msgs.length && (
        <div className="card card-b">
          <p style={{ marginBottom: 12 }}>Ciao! Conosco iscritti di LUCE e Bootcamp, rate, fatture e movimenti aggiornati a questo momento. Prova a chiedermi:</p>
          <div className="chips">{SUGGERIMENTI.map((s) => <button key={s} className="chip" type="button" onClick={() => invia(s)}>{s}</button>)}</div>
        </div>
      )}
      {msgs.map((m, i) => <div key={i} className={`msg ${m.role === 'user' ? 'user' : 'ai'}`}>{m.content}</div>)}
      {loading && <div className="msg ai muted">Sto guardando i dati…</div>}
      {errore && <div className="banner err" role="alert">{errore}</div>}
      <div ref={fine} />
      <form className="copy" style={{ position: 'sticky', bottom: 16 }} onSubmit={(e) => { e.preventDefault(); invia(testo); }}>
        <input className="fin" value={testo} onChange={(e) => setTesto(e.target.value)} placeholder="Scrivi una domanda…" aria-label="Domanda" style={{ padding: '12px 14px', background: 'var(--surface)' }} />
        <button className="btn pri" type="submit" disabled={loading || !testo.trim()}>Invia</button>
        {msgs.length > 0 && <button className="btn" type="button" onClick={() => setMsgs([])}>Nuova chat</button>}
      </form>
    </div>
  );
}
