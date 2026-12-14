import PageHeader from '@/components/PageHeader';
import Flash from '@/components/Flash';
import NuovaIscrizioneForm from './NuovaIscrizioneForm';
import { requireSession } from '@/lib/session';
import { oggi } from '@/lib/format';

export const metadata = { title: 'Nuova iscrizione' };

export default async function NuovaPage({ searchParams }: { searchParams: { persona?: string; ok?: string; error?: string } }) {
  const { supabase } = await requireSession();
  const [{ data: percorsi }, { data: persone }] = await Promise.all([
    supabase.from('percorsi').select('id, nome, edizione, prezzo_listino').eq('attivo', true).order('data_inizio', { ascending: false, nullsFirst: false }),
    supabase.from('persone').select('id, nome, email').order('nome').limit(2000),
  ]);
  return (
    <>
      <PageHeader title="Nuova iscrizione" sub="Anagrafica, piano rate e link di firma in un solo passaggio" />
      <div className="wrap" style={{ maxWidth: 980 }}>
        <Flash searchParams={searchParams} />
        {!percorsi?.length && <div className="banner info">Non ci sono percorsi attivi: creane uno in Percorsi (serve un account admin).</div>}
        <NuovaIscrizioneForm percorsi={percorsi ?? []} persone={persone ?? []} personaIniziale={searchParams.persona ?? ''} oggi={oggi()} />
      </div>
    </>
  );
}
