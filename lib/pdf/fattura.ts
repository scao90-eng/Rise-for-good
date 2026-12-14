import { rgb } from 'pdf-lib';
import { Scrittore, sicuro } from './scrittore';
import { metodoEs } from '@/lib/format';

export type FatturaPdf = {
  serie: string; anno: number; numero: number; data_emissione: string;
  cliente_nome: string; cliente_nif: string | null; cliente_indirizzo: string | null;
  descrizione: string; imponibile: number; imposta_nome: string; imposta_aliquota: number;
  imposta_importo: number; totale: number; metodo: string | null; data_pagamento: string | null;
  annullata: boolean;
  emittente: {
    ragione_sociale: string; nif: string; indirizzo: string; cap: string; citta: string;
    provincia: string; paese: string; email: string; telefono: string; iban: string; nota_fattura: string;
  };
};

export const codiceFattura = (f: { serie: string; anno: number; numero: number }) =>
  `${f.serie}-${f.anno}/${String(f.numero).padStart(4, '0')}`;

const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const fecha = (d: string | null) => {
  if (!d) return '—';
  const [y, m, g] = d.slice(0, 10).split('-');
  return `${g}/${m}/${y}`;
};

// Factura en español (emisor: sociedad española). Importe total con impuesto desglosado.
export async function generaFattura(f: FatturaPdf): Promise<Uint8Array> {
  const s = await Scrittore.crea();
  const { page, margin, W } = s;
  const e = f.emittente;

  await s.logo(90);
  s.testo('FACTURA', { size: 20, bold: true, center: true, gap: 2 });
  s.testo(`N.º ${codiceFattura(f)}`, { size: 11, center: true, gap: 2 });
  s.testo(`Fecha de expedición: ${fecha(f.data_emissione)}`, { size: 10, center: true, gap: 18 });
  if (f.annullata) s.testo('ANULADA', { size: 14, bold: true, center: true, color: [0.7, 0.15, 0.15], gap: 12 });

  // Emisor / Cliente in due colonne
  const top = s.y;
  const col = (x: number, titolo: string, righe: string[]) => {
    let y = top;
    page.drawText(titolo, { x, y: y - 9, size: 9, font: s.bold, color: rgb(0.45, 0.42, 0.38) });
    y -= 16;
    for (const r of righe.filter(Boolean)) {
      for (const line of s.righe(r, s.font, 10, W / 2 - margin - 10)) {
        page.drawText(line, { x, y: y - 10, size: 10, font: s.font, color: rgb(0.1, 0.1, 0.1) });
        y -= 13;
      }
    }
    return y;
  };
  const y1 = col(margin, 'EMISOR', [
    e.ragione_sociale,
    `NIF: ${e.nif || '(pendiente de asignación)'}`,
    e.indirizzo,
    `${e.cap} ${e.citta} (${e.provincia}) - ${e.paese}`,
    e.email,
    e.telefono,
  ]);
  const y2 = col(W / 2 + 10, 'CLIENTE', [
    f.cliente_nome,
    f.cliente_nif ? `NIF / Cód. fiscal: ${f.cliente_nif}` : '',
    f.cliente_indirizzo ?? '',
  ]);
  s.y = Math.min(y1, y2) - 20;

  // Tabella
  const xImporte = W - margin;
  const header = (label: string, x: number, right = false) => {
    const w = s.bold.widthOfTextAtSize(label, 9);
    page.drawText(label, { x: right ? x - w : x, y: s.y - 9, size: 9, font: s.bold, color: rgb(0.45, 0.42, 0.38) });
  };
  header('CONCEPTO', margin);
  header('IMPORTE', xImporte, true);
  s.y -= 14;
  s.linea();
  s.y -= 8;
  const descLines = s.righe(f.descrizione, s.font, 10, W - margin * 2 - 110);
  const startY = s.y;
  for (const line of descLines) {
    page.drawText(line, { x: margin, y: s.y - 10, size: 10, font: s.font });
    s.y -= 13;
  }
  const imp = eur.format(Number(f.imponibile));
  page.drawText(sicuro(imp), { x: xImporte - s.font.widthOfTextAtSize(sicuro(imp), 10), y: startY - 10, size: 10, font: s.font });
  s.y -= 10;
  s.linea();
  s.y -= 14;

  const riga = (label: string, valore: string, bold = false) => {
    const f2 = bold ? s.bold : s.font;
    const v = sicuro(valore);
    page.drawText(label, { x: W - margin - 260, y: s.y - 10, size: bold ? 11 : 10, font: f2 });
    page.drawText(v, { x: xImporte - f2.widthOfTextAtSize(v, bold ? 11 : 10), y: s.y - 10, size: bold ? 11 : 10, font: f2 });
    s.y -= bold ? 18 : 15;
  };
  // Senza imposta (vendite fuori Ceuta) niente righe d'imposta: vale la nota in fattura.
  if (Number(f.imposta_aliquota) > 0) {
    riga('Base imponible', eur.format(Number(f.imponibile)));
    riga(`${f.imposta_nome || 'Impuesto'} (${Number(f.imposta_aliquota).toLocaleString('es-ES')} %)`, eur.format(Number(f.imposta_importo)));
  }
  riga('TOTAL', eur.format(Number(f.totale)), true);
  s.y -= 16;

  s.testo(`Forma de pago: ${metodoEs(f.metodo)}${f.data_pagamento ? ` - Pagado el ${fecha(f.data_pagamento)}` : ''}`, { size: 10 });
  if (e.iban && f.metodo === 'bonifico') s.testo(`IBAN: ${e.iban}`, { size: 10 });
  if (e.nota_fattura) {
    s.y -= 6;
    s.testo(e.nota_fattura, { size: 9, italic: true });
  }
  return s.salva();
}
