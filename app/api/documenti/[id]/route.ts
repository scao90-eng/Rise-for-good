import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { generaPresaVisione, type DatiPresaVisione } from '@/lib/pdf/presaVisione';

export const dynamic = 'force-dynamic';

// PDF di un documento: firmato → link temporaneo allo storage; da firmare → anteprima generata al volo.
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const s = await getSession();
  if (!s) return new NextResponse('Non autorizzato', { status: 401 });
  // La lettura passa dalla RLS: se l'utente non può vedere il documento, non esiste.
  const { data: doc } = await s.supabase.from('documenti').select('id, titolo, dati, pdf_path').eq('id', params.id).maybeSingle();
  if (!doc) return new NextResponse('Documento non trovato', { status: 404 });

  if (doc.pdf_path) {
    const admin = createAdminClient();
    if (!admin) return new NextResponse('Storage non configurato', { status: 500 });
    const { data } = await admin.storage.from('documenti').createSignedUrl(doc.pdf_path, 120);
    if (!data?.signedUrl) return new NextResponse('File non disponibile', { status: 404 });
    return NextResponse.redirect(data.signedUrl);
  }
  const pdf = await generaPresaVisione(doc.dati as DatiPresaVisione);
  return new NextResponse(Buffer.from(pdf), {
    headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="Anteprima_presa_visione.pdf"', 'Cache-Control': 'no-store' },
  });
}
