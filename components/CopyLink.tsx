'use client';

import { useState } from 'react';

// Link di firma da copiare o aprire direttamente in WhatsApp con un messaggio pronto.
export default function CopyLink({ url, telefono, nome, cosa = 'la presa visione' }: { url: string; telefono?: string | null; nome?: string; cosa?: string }) {
  const [copied, setCopied] = useState(false);
  const testo = `Ciao${nome ? ' ' + nome.split(' ')[0] : ''}! Ecco il link per leggere e firmare ${cosa}: ${url}`;
  const wa = `https://wa.me/${(telefono ?? '').replace(/[^\d]/g, '')}?text=${encodeURIComponent(testo)}`;
  return (
    <div className="copy">
      <input className="fin sm" readOnly value={url} aria-label="Link di firma" onFocus={(e) => e.currentTarget.select()} />
      <button type="button" className="btn sm" onClick={async () => { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); }}>
        {copied ? 'Copiato ✓' : 'Copia'}
      </button>
      <a className="btn sm pri" href={wa} target="_blank" rel="noreferrer">WhatsApp</a>
    </div>
  );
}
