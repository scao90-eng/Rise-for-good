import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { generaFattura, codiceFattura, type FatturaPdf } from '@/lib/pdf/fattura';

export const dynamic = 'force-dynamic';

// PDF della fattura, rigenerato dai dati salvati (emittente "congelato" al momento dell'emissione).
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const s = await getSession();
  if (!s?.isAdmin) return new NextResponse('Non autorizzato', { status: 401 });
  const { data: f } = await s.supabase.from('fatture').select('*').eq('id', params.id).maybeSingle();
  if (!f) return new NextResponse('Fattura non trovata', { status: 404 });
  const pdf = await generaFattura(f as FatturaPdf);
  const nome = `Factura_${codiceFattura(f).replace(/[^\w-]/g, '_')}_${String(f.cliente_nome).normalize('NFD').replace(/[^\w-]+/g, '_')}.pdf`;
  return new NextResponse(Buffer.from(pdf), {
    headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${nome}"`, 'Cache-Control': 'no-store' },
  });
}
