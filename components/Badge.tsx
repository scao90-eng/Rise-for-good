import { statoRata, STATO_RATA } from '@/lib/rate';

export default function Badge({ tone, children }: { tone: string; children: React.ReactNode }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

export function BadgeRata({ r }: { r: { pagata_il: string | null; scadenza: string | null } }) {
  const s = STATO_RATA[statoRata(r)];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

const DOC: Record<string, [string, string]> = {
  da_firmare: ['Da firmare', 'warn'], firmato: ['Firmato', 'good'], annullato: ['Annullato', 'muted'],
};
export function BadgeDoc({ stato }: { stato: string }) {
  const [l, t] = DOC[stato] ?? [stato, 'muted'];
  return <Badge tone={t}>{l}</Badge>;
}

const ISCR: Record<string, [string, string]> = {
  da_firmare: ['In attesa di firma', 'warn'], attiva: ['Attiva', 'good'], completata: ['Completata', 'gold'], ritirata: ['Ritirata', 'muted'],
};
export function BadgeIscrizione({ stato }: { stato: string }) {
  const [l, t] = ISCR[stato] ?? [stato, 'muted'];
  return <Badge tone={t}>{l}</Badge>;
}
