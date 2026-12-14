import Anthropic from '@anthropic-ai/sdk';
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { aiConfigured, contestoDati, chiediAClaude } from '@/lib/ai';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function POST(req: Request) {
  const s = await getSession();
  if (!s?.isAdmin) return NextResponse.json({ error: 'Non autorizzato' }, { status: 401 });
  if (!aiConfigured()) return NextResponse.json({ error: 'Assistente non configurato: aggiungi ANTHROPIC_API_KEY nelle variabili d\'ambiente di Vercel.' }, { status: 500 });

  const body = (await req.json().catch(() => null)) as { messages?: { role: string; content: string }[] } | null;
  const messaggi = (body?.messages ?? [])
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-20)
    .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content.slice(0, 8000) }));
  if (!messaggi.length || messaggi[0].role !== 'user') return NextResponse.json({ error: 'Messaggio vuoto' }, { status: 400 });

  try {
    const risposta = await chiediAClaude(await contestoDati(s.supabase), messaggi);
    return NextResponse.json({ risposta });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return NextResponse.json({ error: 'Troppe richieste in poco tempo: riprova tra un minuto.' }, { status: 429 });
    if (e instanceof Anthropic.AuthenticationError) return NextResponse.json({ error: 'Chiave API di Claude non valida.' }, { status: 500 });
    if (e instanceof Anthropic.APIError) return NextResponse.json({ error: `Errore dell'assistente (${e.status}). Riprova.` }, { status: 502 });
    return NextResponse.json({ error: 'Errore imprevisto. Riprova.' }, { status: 500 });
  }
}
