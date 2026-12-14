import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

// File della fattura di una spesa: link temporaneo allo storage privato (solo admin).
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const s = await getSession();
  if (!s?.isAdmin) return new NextResponse('Non autorizzato', { status: 401 });
  const { data: m } = await s.supabase.from('movimenti').select('allegato_path').eq('id', params.id).maybeSingle();
  if (!m?.allegato_path) return new NextResponse('Nessun file allegato', { status: 404 });
  const admin = createAdminClient();
  if (!admin) return new NextResponse('Storage non configurato', { status: 500 });
  const { data } = await admin.storage.from('documenti').createSignedUrl(m.allegato_path, 120);
  if (!data?.signedUrl) return new NextResponse('File non disponibile', { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}
