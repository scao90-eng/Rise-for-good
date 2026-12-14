'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { firmaDocumento, type EsitoFirma } from '@/lib/actions/documenti';

export default function FirmaForm({ token, nome: nomeIniziale, aperto = false }: { token: string; nome: string; aperto?: boolean }) {
  // Link aperto: nome, email e telefono li inserisce la persona.
  const [nome, setNome] = useState(nomeIniziale);
  const [email, setEmail] = useState('');
  const [telefono, setTelefono] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [firma, setFirma] = useState('');
  const [luogo, setLuogo] = useState('');
  const [cf, setCf] = useState('');
  const [residenza, setResidenza] = useState('');
  const [accetto, setAccetto] = useState(false);
  const [esito, setEsito] = useState<EsitoFirma | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ratio = window.devicePixelRatio || 1;
    const rect = c.getBoundingClientRect();
    c.width = rect.width * ratio;
    c.height = rect.height * ratio;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1d1a17';
  }, []);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    drawing.current = true;
    const { x, y } = pos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = pos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };
  const up = () => {
    if (!drawing.current) return;
    drawing.current = false;
    if (canvas.current) setFirma(canvas.current.toDataURL('image/png'));
  };
  const clear = () => {
    const c = canvas.current;
    c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
    setFirma('');
  };

  if (esito?.ok) {
    return (
      <div className="banner ok" style={{ marginTop: 20, textAlign: 'center' }}>
        <b>Grazie {nome.split(' ')[0]}! Documento firmato e salvato. ✓</b>
        {esito.downloadUrl && <div style={{ marginTop: 10 }}><a className="btn pri" href={esito.downloadUrl}>Scarica la tua copia (PDF)</a></div>}
      </div>
    );
  }

  return (
    <form
      style={{ marginTop: 8 }}
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => setEsito(await firmaDocumento({ token, firma, luogo, codiceFiscale: cf, residenza, accetto, ...(aperto ? { nome, email, telefono } : {}) })));
      }}
    >
      {aperto && <>
        <h3 style={{ margin: '4px 0 2px' }}>I tuoi dati</h3>
        <div className="frow">
          <div><label className="fld" htmlFor="nome">Nome e cognome *</label><input id="nome" className="fin" value={nome} onChange={(e) => setNome(e.target.value)} required autoComplete="name" /></div>
          <div><label className="fld" htmlFor="email">Email *</label><input id="email" type="email" className="fin" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /></div>
        </div>
        <label className="fld" htmlFor="tel">Telefono</label>
        <input id="tel" type="tel" className="fin" value={telefono} onChange={(e) => setTelefono(e.target.value)} autoComplete="tel" />
      </>}
      <div className="frow">
        <div><label className="fld" htmlFor="cf">Codice fiscale (o documento d&apos;identità)</label><input id="cf" className="fin" value={cf} onChange={(e) => setCf(e.target.value)} /></div>
        <div><label className="fld" htmlFor="luogo">Luogo di firma *</label><input id="luogo" className="fin" value={luogo} onChange={(e) => setLuogo(e.target.value)} required placeholder="Es. Milano" /></div>
      </div>
      <label className="fld" htmlFor="res">Residenza (via, città, CAP)</label>
      <input id="res" className="fin" value={residenza} onChange={(e) => setResidenza(e.target.value)} />
      <label className="fld" htmlFor="sig">Firma *</label>
      <canvas id="sig" ref={canvas} className="sigpad" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up} aria-label="Riquadro firma" />
      <div className="btns" style={{ justifyContent: 'space-between', marginTop: 6 }}>
        <span className="hint" style={{ margin: 0 }}>Firma con il dito o con il mouse nel riquadro.</span>
        <button type="button" className="btn sm ghost" onClick={clear}>Cancella firma</button>
      </div>
      <label className="check"><input type="checkbox" checked={accetto} onChange={(e) => setAccetto(e.target.checked)} /> Ho letto e accetto le condizioni e il piano di pagamento</label>
      {esito && !esito.ok && <div className="banner err" role="alert" style={{ marginTop: 12 }}>{esito.error}</div>}
      <button className="btn pri" type="submit" style={{ width: '100%', marginTop: 16, padding: '12px 16px' }} disabled={pending || !firma || !accetto || !luogo.trim() || (aperto && (!nome.trim() || !email.trim()))}>
        {pending ? 'Salvo il documento…' : 'Firma e conferma'}
      </button>
    </form>
  );
}
