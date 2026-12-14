import { addMesi, oggi, addGiorni } from '@/lib/format';

export type Rata = {
  id: string; iscrizione_id: string; numero: number; importo: number;
  scadenza: string | null; pagata_il: string | null; metodo: string | null; note: string | null;
};

export type StatoRata = 'pagata' | 'scaduta' | 'in_scadenza' | 'futura';

// in_scadenza = entro 7 giorni.
export function statoRata(r: Pick<Rata, 'pagata_il' | 'scadenza'>, today = oggi()): StatoRata {
  if (r.pagata_il) return 'pagata';
  if (!r.scadenza) return 'futura';
  if (r.scadenza < today) return 'scaduta';
  if (r.scadenza <= addGiorni(today, 7)) return 'in_scadenza';
  return 'futura';
}

export const STATO_RATA: Record<StatoRata, { label: string; tone: string }> = {
  pagata: { label: 'Pagata', tone: 'good' },
  scaduta: { label: 'Scaduta', tone: 'crit' },
  in_scadenza: { label: 'In scadenza', tone: 'warn' },
  futura: { label: 'Da pagare', tone: 'muted' },
};

export const etichettaRata = (n: number) => (n === 0 ? 'Acconto' : `Rata ${n}`);

// Piano rate: acconto opzionale + N rate mensili uguali (centesimi di resto sull'ultima).
export function generaPiano(opts: { totale: number; acconto: number; nRate: number; primaScadenza: string; dataAcconto?: string }) {
  const { totale, acconto, nRate, primaScadenza, dataAcconto } = opts;
  const out: { numero: number; importo: number; scadenza: string }[] = [];
  if (acconto > 0) out.push({ numero: 0, importo: acconto, scadenza: dataAcconto || oggi() });
  const resto = Math.round((totale - acconto) * 100);
  if (nRate > 0 && resto > 0) {
    const base = Math.floor(resto / nRate);
    for (let i = 0; i < nRate; i++) {
      const cents = i === nRate - 1 ? resto - base * (nRate - 1) : base;
      out.push({ numero: i + 1, importo: cents / 100, scadenza: addMesi(primaScadenza, i) });
    }
  }
  return out;
}

// Riassunto di una lista di rate (pagato, residuo, scaduto).
export function riepilogo(rate: Pick<Rata, 'importo' | 'pagata_il' | 'scadenza'>[], today = oggi()) {
  let pagato = 0, residuo = 0, scaduto = 0;
  for (const r of rate) {
    const imp = Number(r.importo);
    if (r.pagata_il) pagato += imp;
    else {
      residuo += imp;
      if (r.scadenza && r.scadenza < today) scaduto += imp;
    }
  }
  return { pagato, residuo, scaduto, totale: pagato + residuo };
}
