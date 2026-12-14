import { NextResponse } from 'next/server';
import { zipSync, strToU8, type Zippable } from 'fflate';
import { getSession } from '@/lib/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { generaFattura, codiceFattura, type FatturaPdf } from '@/lib/pdf/fattura';
import { metodoEs } from '@/lib/format';
import { categoriaLabel } from '@/lib/categorie';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const nomeFile = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '').slice(0, 60);
const num = (n: number | string | null | undefined) => Number(n ?? 0).toFixed(2).replace('.', ',');
const fecha = (d: string | null | undefined) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '');
// CSV per Excel (spagnolo/italiano): separatore ";" e BOM per gli accenti.
const csv = (righe: (string | number | null | undefined)[][]) =>
  strToU8('﻿' + righe.map((r) => r.map((c) => {
    const v = String(c ?? '');
    return /[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  }).join(';')).join('\r\n') + '\r\n');

// Pacchetto per il commercialista: fatture emesse (PDF + elenco), spese con i file caricati (+ elenco),
// altre entrate e dividendi. ?da=AAAA-MM-GG&a=AAAA-MM-GG (a escluso).
export async function GET(req: Request) {
  const s = await getSession();
  if (!s?.isAdmin) return new NextResponse('Non autorizzato', { status: 401 });
  const u = new URL(req.url);
  const da = u.searchParams.get('da') ?? '', a = u.searchParams.get('a') ?? '';
  if (!ISO.test(da) || !ISO.test(a) || da >= a) return new NextResponse('Periodo non valido', { status: 400 });

  const [{ data: fatture }, { data: mov }, { data: attivita }] = await Promise.all([
    s.supabase.from('fatture').select('*').gte('data_emissione', da).lt('data_emissione', a).order('anno').order('numero'),
    s.supabase.from('movimenti').select('*').gte('data', da).lt('data', a).order('data'),
    s.supabase.from('attivita').select('id, nome'),
  ]);
  const nomeAtt = new Map((attivita ?? []).map((x) => [x.id, x.nome as string]));
  const files: Zippable = {};
  const store = (path: string, bytes: Uint8Array) => { files[path] = [bytes, { level: 0 }]; };

  // Fatture emesse
  const righeF: (string | number | null)[][] = [['Número', 'Fecha', 'Cliente', 'NIF cliente', 'Concepto', 'Actividad', 'Base imponible', 'Impuesto', 'Tipo %', 'Cuota', 'Total', 'Forma de pago', 'Fecha de cobro', 'Anulada']];
  for (const f of fatture ?? []) {
    const codice = codiceFattura(f);
    const pdf = await generaFattura(f as FatturaPdf);
    store(`Facturas_emitidas/${nomeFile(codice)}_${nomeFile(f.cliente_nome)}${f.annullata ? '_ANULADA' : ''}.pdf`, pdf);
    righeF.push([codice, fecha(f.data_emissione), f.cliente_nome, f.cliente_nif, f.descrizione, f.attivita_id ? nomeAtt.get(f.attivita_id) ?? '' : '',
      num(f.imponibile), f.imposta_nome, num(f.imposta_aliquota), num(f.imposta_importo), num(f.totale),
      f.metodo ? metodoEs(f.metodo) : '', fecha(f.data_pagamento), f.annullata ? 'Sí' : 'No']);
  }
  files['Facturas_emitidas.csv'] = csv(righeF);

  // Spese con file allegati
  const admin = createAdminClient();
  const righeS: (string | number | null)[][] = [['Fecha', 'Proveedor', 'Nº factura', 'Concepto', 'Categoría', 'Actividad', 'Importe', 'Forma de pago', 'Archivo']];
  const altre: (string | number | null)[][] = [['Fecha', 'Tipo', 'Concepto', 'Categoría', 'Actividad', 'Importe', 'Forma de pago']];
  const usati = new Set<string>();
  for (const m of mov ?? []) {
    const att = m.attivita_id ? nomeAtt.get(m.attivita_id) ?? '' : 'General';
    if (m.tipo !== 'spesa') {
      altre.push([fecha(m.data), m.tipo === 'entrata' ? 'Ingreso' : 'Dividendo', m.descrizione, categoriaLabel(m.tipo, m.categoria), att, num(m.importo), m.metodo ? metodoEs(m.metodo) : '']);
      continue;
    }
    let archivo = 'FALTA';
    if (m.allegato_path && admin) {
      const { data: blob } = await admin.storage.from('documenti').download(m.allegato_path);
      if (blob) {
        const ext = m.allegato_path.split('.').pop() ?? 'pdf';
        let base = [m.data, nomeFile(m.fornitore || m.descrizione), m.numero_documento ? nomeFile(m.numero_documento) : ''].filter(Boolean).join('_');
        for (let i = 2; usati.has(base); i++) base = base.replace(/(_\d+)?$/, `_${i}`);
        usati.add(base);
        archivo = `Gastos/${base}.${ext}`;
        store(archivo, new Uint8Array(await blob.arrayBuffer()));
      }
    }
    righeS.push([fecha(m.data), m.fornitore, m.numero_documento, m.descrizione, categoriaLabel('spesa', m.categoria), att, num(m.importo), m.metodo ? metodoEs(m.metodo) : '', archivo]);
  }
  files['Gastos.csv'] = csv(righeS);
  if (altre.length > 1) files['Otros_ingresos_y_dividendos.csv'] = csv(altre);

  const zip = zipSync(files, { level: 6 });
  const etichetta = nomeFile(u.searchParams.get('nome') ?? '') || `${da}_${a}`;
  const nome = `RiseForGood_${etichetta}.zip`;
  return new NextResponse(Buffer.from(zip), {
    headers: { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${nome}"`, 'Cache-Control': 'no-store' },
  });
}
