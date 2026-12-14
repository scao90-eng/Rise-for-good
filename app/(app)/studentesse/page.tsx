import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import Flash from '@/components/Flash';
import Badge from '@/components/Badge';
import { requireSession } from '@/lib/session';
import { euro, oggi } from '@/lib/format';
import { riepilogo } from '@/lib/rate';
import { percorsoLabel } from '@/lib/queries';

export const metadata = { title: 'Iscritti' };

type Riga = {
  id: string; nome: string; email: string | null; telefono: string | null;
  iscrizioni: { id: string; stato: string; totale: number; percorso_id: string; percorsi: { nome: string; edizione: string } | null; rate: { importo: number; pagata_il: string | null; scadenza: string | null }[] }[];
};

const FILTRI = [
  ['tutte', 'Tutte'], ['ritardo', 'In ritardo'], ['firma', 'In attesa di firma'], ['attive', 'Attive'], ['saldate', 'Saldate'],
] as const;

export default async function StudentessePage({ searchParams }: { searchParams: { q?: string; f?: string; p?: string; ok?: string; error?: string } }) {
  const { supabase, isAdmin } = await requireSession();
  const q = (searchParams.q ?? '').trim();
  const f = searchParams.f ?? 'tutte';
  const percorsoId = searchParams.p ?? '';

  let query = supabase.from('persone')
    .select('id, nome, email, telefono, iscrizioni(id, stato, totale, percorso_id, percorsi(nome, edizione), rate(importo, pagata_il, scadenza))')
    .order('nome');
  if (q) {
    const safe = q.replace(/[%,()]/g, ' ');
    query = query.or(`nome.ilike.%${safe}%,email.ilike.%${safe}%,telefono.ilike.%${safe}%`);
  }
  const [{ data }, { data: percorsi }] = await Promise.all([
    query.limit(500),
    supabase.from('percorsi').select('id, nome, edizione, attivita(nome, ordine)').order('data_inizio', { ascending: false, nullsFirst: false }),
  ]);
  const today = oggi();

  const righe = ((data ?? []) as unknown as Riga[])
    .filter((p) => !percorsoId || p.iscrizioni.some((i) => i.percorso_id === percorsoId))
    .map((p) => {
      const iscr = p.iscrizioni.filter((i) => i.stato !== 'ritirata');
      const r = riepilogo(iscr.flatMap((i) => i.rate), today);
      const daFirmare = iscr.some((i) => i.stato === 'da_firmare');
      return { ...p, r, daFirmare, attive: iscr.length };
    })
    .filter((p) => {
      if (f === 'ritardo') return p.r.scaduto > 0;
      if (f === 'firma') return p.daFirmare;
      if (f === 'attive') return p.attive > 0 && p.r.residuo > 0;
      if (f === 'saldate') return p.attive > 0 && p.r.residuo === 0;
      return true;
    });

  const href = (nf: string) => `/studentesse?f=${nf}${q ? `&q=${encodeURIComponent(q)}` : ''}${percorsoId ? `&p=${percorsoId}` : ''}`;
  return (
    <>
      <PageHeader title="Iscritti" sub={`${righe.length} ${righe.length === 1 ? 'persona' : 'persone'}${q ? ` per "${q}"` : ''}`}>
        <Link className="btn pri" href="/studentesse/nuova">+ Nuova iscrizione</Link>
      </PageHeader>
      <div className="wrap">
        <Flash searchParams={searchParams} />
        <div className="btns" style={{ marginBottom: 14, justifyContent: 'space-between' }}>
          <div className="tabs" style={{ margin: 0 }}>
            {FILTRI.map(([k, l]) => <Link key={k} className={`tab${f === k ? ' on' : ''}`} href={href(k)}>{l}</Link>)}
          </div>
          <form className="inline-form" action="/studentesse">
            <input type="hidden" name="f" value={f} />
            <input className="fin sm" name="q" defaultValue={q} placeholder="Nome, email, telefono" aria-label="Cerca" />
            <select className="fin sm" name="p" defaultValue={percorsoId} aria-label="Percorso">
              <option value="">Tutti i percorsi</option>
              {Array.from(new Set((percorsi ?? []).map((p) => (p.attivita as unknown as { nome: string } | null)?.nome ?? ''))).map((a) => (
                <optgroup key={a} label={a}>
                  {(percorsi ?? []).filter((p) => ((p.attivita as unknown as { nome: string } | null)?.nome ?? '') === a).map((p) => <option key={p.id} value={p.id}>{percorsoLabel(p)}</option>)}
                </optgroup>
              ))}
            </select>
            <button className="btn sm" type="submit">Filtra</button>
          </form>
        </div>
        <div className="card tbl-scroll">
          <table className="tbl">
            <thead><tr><th>Persona</th><th>Percorso</th><th>Stato</th>{isAdmin && <><th className="num">Pagato</th><th className="num">Residuo</th></>}<th style={{ width: 160 }}>Avanzamento</th></tr></thead>
            <tbody>
              {righe.map((p) => {
                const perc = p.r.totale ? Math.round((p.r.pagato / p.r.totale) * 100) : 0;
                const iscr = p.iscrizioni.filter((i) => i.stato !== 'ritirata');
                return (
                  <tr key={p.id}>
                    <td>
                      <Link className="row-link" href={`/studentesse/${p.id}`}>{p.nome}</Link>
                      <div className="muted" style={{ fontSize: 12 }}>{p.telefono || p.email || ''}</div>
                    </td>
                    <td className="muted">{iscr.map((i) => percorsoLabel(i.percorsi)).join(', ') || '—'}</td>
                    <td>
                      {p.r.scaduto > 0 ? <Badge tone="crit">In ritardo · {euro(p.r.scaduto)}</Badge>
                        : p.daFirmare ? <Badge tone="warn">Da firmare</Badge>
                        : !iscr.length ? <Badge tone="muted">Nessuna iscrizione</Badge>
                        : p.r.residuo === 0 ? <Badge tone="gold">Saldata</Badge>
                        : <Badge tone="good">In regola</Badge>}
                    </td>
                    {isAdmin && <><td className="num">{euro(p.r.pagato)}</td><td className="num">{euro(p.r.residuo)}</td></>}
                    <td><div className="progress" title={`${perc}% pagato`}><span style={{ width: `${perc}%` }} /></div></td>
                  </tr>
                );
              })}
              {!righe.length && <tr><td colSpan={6} className="empty">Nessuna persona trovata.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
