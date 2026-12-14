import PageHeader from '@/components/PageHeader';
import Flash from '@/components/Flash';
import NuovaIscrizioneForm from './NuovaIscrizioneForm';
import { requireSession } from '@/lib/session';
import { oggi } from '@/lib/format';

export const metadata = { title: 'Nuova iscrizione' };

export default async function NuovaPage({ searchParams }: { searchParams: { persona?: string; ok?: string; error?: string } }) {
  const { supabase } = await requireSession();
  const [{ data: percorsi }, { data: persone }] = await Promise.all([
    supabase.from('percorsi').select('id, nome, edizione, prezzo_listino, attivita!inner(nome, ordine, attiva)').eq('attivo', true).eq('attivita.attiva', true).order('data_inizio', { ascending: false, nullsFirst: false }),
    supabase.from('persone').select('id, nome, email').order('nome').limit(2000),
  ]);
  return (
    <>
      <PageHeader title="Nuova iscrizione" sub="Anagrafica, piano rate e link di firma in un solo passaggio" />
      <div className="wrap" style={{ maxWidth: 980 }}>
        <Flash searchParams={searchParams} />
        {!percorsi?.length && <div className="banner info">Non ci sono percorsi attivi: creane uno in Attività e percorsi (serve un account admin), oppure chiedi di essere abilitato a un'attività.</div>}
        <NuovaIscrizioneForm percorsi={(percorsi ?? []).map((p) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const a = p.attivita as any;
          return { id: p.id, nome: p.nome, edizione: p.edizione, prezzo_listino: p.prezzo_listino, attivita: a?.nome ?? '', ordine: a?.ordine ?? 0 };
        }).sort((x, y) => x.ordine - y.ordine)} persone={persone ?? []} personaIniziale={searchParams.persona ?? ''} oggi={oggi()} />
      </div>
    </>
  );
}
