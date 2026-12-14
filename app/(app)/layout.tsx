export const dynamic = 'force-dynamic';

import Sidebar from '@/components/Sidebar';
import { requireSession } from '@/lib/session';
import { oggi } from '@/lib/format';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, profilo, isAdmin } = await requireSession();
  const [{ count: scadute }, { count: daFirmare }] = await Promise.all([
    isAdmin
      ? supabase.from('rate').select('id', { count: 'exact', head: true }).is('pagata_il', null).lt('scadenza', oggi())
      : Promise.resolve({ count: 0 }),
    supabase.from('documenti').select('id', { count: 'exact', head: true }).eq('stato', 'da_firmare'),
  ]);
  return (
    <div className="app">
      <Sidebar nome={profilo.nome || profilo.email} ruolo={profilo.ruolo} isAdmin={isAdmin} scadute={scadute ?? 0} daFirmare={daFirmare ?? 0} />
      <div className="main">{children}</div>
    </div>
  );
}
