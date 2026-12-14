// Formati condivisi (euro, date) e etichette.

export type Metodo = 'bonifico' | 'stripe' | 'paypal' | 'klarna' | 'contanti';

export const METODI: { id: Metodo; label: string; es: string; commissione: number }[] = [
  { id: 'bonifico', label: 'Bonifico', es: 'Transferencia bancaria', commissione: 0 },
  { id: 'stripe', label: 'Stripe', es: 'Tarjeta (Stripe)', commissione: 0.04 },
  { id: 'paypal', label: 'PayPal', es: 'PayPal', commissione: 0.029 },
  { id: 'klarna', label: 'Klarna', es: 'Klarna', commissione: 0.059 },
  { id: 'contanti', label: 'Contanti', es: 'Efectivo', commissione: 0 },
];
export const metodoLabel = (m: string | null | undefined) => METODI.find((x) => x.id === m)?.label ?? '—';
export const metodoEs = (m: string | null | undefined) => METODI.find((x) => x.id === m)?.es ?? '—';
export const commissione = (m: string | null | undefined, importo: number) =>
  Math.round(importo * (METODI.find((x) => x.id === m)?.commissione ?? 0) * 100) / 100;

const eur = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
export const euro = (n: number | string | null | undefined) => eur.format(Number(n ?? 0));

// Le date arrivano dal DB come 'YYYY-MM-DD': le trattiamo come date "di calendario" (niente fusi).
export function data(d: string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', year: 'numeric' }) {
  if (!d) return '—';
  const [y, m, g] = d.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, g)).toLocaleDateString('it-IT', { ...opts, timeZone: 'UTC' });
}
export const dataLunga = (d: string | null | undefined) => data(d, { day: 'numeric', month: 'long', year: 'numeric' });

// Oggi in ora di Ceuta/Madrid, come 'YYYY-MM-DD'.
export function oggi(): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' }).format(new Date());
}
export function addGiorni(iso: string, giorni: number): string {
  const [y, m, g] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, g + giorni)).toISOString().slice(0, 10);
}
export function addMesi(iso: string, mesi: number): string {
  const [y, m, g] = iso.split('-').map(Number);
  // Fine mese: il 31 gennaio + 1 mese diventa il 28/29 febbraio, non il 3 marzo.
  const ultimo = new Date(Date.UTC(y, m - 1 + mesi + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + mesi, Math.min(g, ultimo))).toISOString().slice(0, 10);
}
export const meseInizio = (iso: string) => iso.slice(0, 8) + '01';
export const nomeMese = (iso: string) => data(iso, { month: 'long', year: 'numeric' });

// Numero d'importo da input utente: accetta "1.200,50", "1200.50", "1200".
export function parseImporto(v: FormDataEntryValue | string | null): number {
  const s = String(v ?? '').trim().replace(/\s|€/g, '');
  if (!s) return NaN;
  const norm = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
  return Math.round(Number(norm) * 100) / 100;
}
