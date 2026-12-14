import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb, PageSizes } from 'pdf-lib';

// I font standard dei PDF coprono solo l'alfabeto latino (WinAnsi): i caratteri
// fuori set (es. "ł", emoji) farebbero fallire il PDF, quindi li semplifichiamo.
const EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
export function sicuro(text: string): string {
  return Array.from(String(text ?? ''))
    .map((c) => {
      const code = c.charCodeAt(0);
      if (c === '\n' || (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || EXTRA.includes(c)) return c;
      const base = c.normalize('NFD').replace(/[̀-ͯ]/g, '');
      return /^[\x20-\x7e]$/.test(base) ? base : '';
    })
    .join('');
}

let logoCache: Uint8Array | null = null;
async function logo(): Promise<Uint8Array | null> {
  if (logoCache) return logoCache;
  try {
    logoCache = new Uint8Array(await readFile(path.join(process.cwd(), 'public', 'luce-logo.jpg')));
    return logoCache;
  } catch {
    return null;
  }
}

// Piccolo "impaginatore" a scorrimento: testo con a capo automatico e nuove pagine.
export class Scrittore {
  doc!: PDFDocument;
  page!: PDFPage;
  font!: PDFFont;
  bold!: PDFFont;
  italic!: PDFFont;
  y = 0;
  readonly margin = 50;
  readonly W = PageSizes.A4[0];
  readonly H = PageSizes.A4[1];
  get maxWidth() { return this.W - this.margin * 2; }

  static async crea() {
    const s = new Scrittore();
    s.doc = await PDFDocument.create();
    s.font = await s.doc.embedFont(StandardFonts.Helvetica);
    s.bold = await s.doc.embedFont(StandardFonts.HelveticaBold);
    s.italic = await s.doc.embedFont(StandardFonts.HelveticaOblique);
    s.nuovaPagina();
    return s;
  }

  nuovaPagina() {
    this.page = this.doc.addPage(PageSizes.A4);
    this.y = this.H - this.margin;
  }

  spazio(needed: number) {
    if (this.y - needed < this.margin) this.nuovaPagina();
  }

  righe(text: string, f: PDFFont, size: number, width: number) {
    const out: string[] = [];
    for (const para of sicuro(text).split('\n')) {
      let cur = '';
      for (const w of para.split(/\s+/)) {
        const test = cur ? cur + ' ' + w : w;
        if (f.widthOfTextAtSize(test, size) > width && cur) { out.push(cur); cur = w; } else cur = test;
      }
      out.push(cur);
    }
    return out;
  }

  testo(text: string, o: { size?: number; bold?: boolean; italic?: boolean; gap?: number; indent?: number; center?: boolean; color?: [number, number, number] } = {}) {
    const size = o.size ?? 10;
    const f = o.bold ? this.bold : o.italic ? this.italic : this.font;
    const indent = o.indent ?? 0;
    const lh = size * 1.32;
    for (const line of this.righe(text, f, size, this.maxWidth - indent)) {
      this.spazio(lh);
      const x = o.center ? (this.W - f.widthOfTextAtSize(line, size)) / 2 : this.margin + indent;
      this.page.drawText(line, { x, y: this.y - size, size, font: f, color: rgb(...(o.color ?? [0.1, 0.1, 0.1])) });
      this.y -= lh;
    }
    this.y -= o.gap ?? 6;
  }

  linea(x1 = this.margin, x2 = this.W - this.margin) {
    this.page.drawLine({ start: { x: x1, y: this.y }, end: { x: x2, y: this.y }, thickness: 0.6, color: rgb(0.75, 0.72, 0.68) });
  }

  async logo(larghezza = 120) {
    const bytes = await logo();
    if (!bytes) return;
    const img = await this.doc.embedJpg(bytes);
    const h = (img.height / img.width) * larghezza;
    this.page.drawImage(img, { x: (this.W - larghezza) / 2, y: this.y - h, width: larghezza, height: h });
    this.y -= h + 14;
  }

  async firma(dataUrl: string, larghezza = 200) {
    const b64 = dataUrl.split(',')[1] ?? '';
    const img = await this.doc.embedPng(Uint8Array.from(Buffer.from(b64, 'base64')));
    const h = (img.height / img.width) * larghezza;
    this.spazio(h + 40);
    this.page.drawImage(img, { x: this.margin, y: this.y - h, width: larghezza, height: h });
    this.y -= h + 4;
    this.linea(this.margin, this.margin + 220);
    this.y -= 14;
  }

  salva() { return this.doc.save(); }
}
