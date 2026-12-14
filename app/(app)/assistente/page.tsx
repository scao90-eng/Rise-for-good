import PageHeader from '@/components/PageHeader';
import Chat from './Chat';
import { requireAdmin } from '@/lib/session';
import { aiConfigured } from '@/lib/ai';

export const metadata = { title: 'Assistente Claude' };

export default async function AssistentePage() {
  await requireAdmin();
  return (
    <>
      <PageHeader title="Assistente Claude" sub="Fai domande su rate, incassi, spese e scadenze: risponde sui dati del gestionale" />
      <div className="wrap" style={{ maxWidth: 900 }}>
        {!aiConfigured() && <div className="banner info">Per attivarlo aggiungi la variabile ANTHROPIC_API_KEY su Vercel (chiave da platform.claude.com).</div>}
        <Chat />
      </div>
    </>
  );
}
