import PageHeader from '@/components/PageHeader';
import Flash from '@/components/Flash';
import Badge from '@/components/Badge';
import SubmitButton from '@/components/SubmitButton';
import { requireAdmin } from '@/lib/session';
import { salvaSocieta, invitaUtente, aggiornaUtente } from '@/lib/actions/impostazioni';

export const metadata = { title: 'Società e team' };

export default async function ImpostazioniPage({ searchParams }: { searchParams: { ok?: string; error?: string } }) {
  const { supabase, user } = await requireAdmin();
  const [{ data: s }, { data: team }] = await Promise.all([
    supabase.from('societa').select('*').eq('id', 1).single(),
    supabase.from('profili').select('*').order('created_at'),
  ]);
  const f = (k: string, label: string, opts: { placeholder?: string; full?: boolean } = {}) => (
    <div style={opts.full ? { gridColumn: '1 / -1' } : undefined}>
      <label className="fld" htmlFor={k}>{label}</label>
      <input id={k} name={k} className="fin" defaultValue={s?.[k] ?? ''} placeholder={opts.placeholder} />
    </div>
  );
  return (
    <>
      <PageHeader title="Società e team" sub="Dati che compaiono in fatture e documenti · accessi" />
      <div className="wrap" style={{ maxWidth: 1000 }}>
        <Flash searchParams={searchParams} />
        <form className="card" action={salvaSocieta}>
          <div className="card-h"><h2>Dati fiscali</h2></div>
          <div className="card-b">
            <div className="frow">
              {f('ragione_sociale', 'Ragione sociale')}
              {f('nif', 'NIF (CIF)', { placeholder: 'In attesa di assegnazione' })}
            </div>
            <div className="frow r4">
              <div style={{ gridColumn: 'span 2' }}>{f('indirizzo', 'Indirizzo')}</div>
              {f('cap', 'CAP')}
              {f('citta', 'Città')}
            </div>
            <div className="frow r4">
              {f('provincia', 'Provincia')}
              {f('paese', 'Paese')}
              {f('email', 'Email')}
              {f('telefono', 'Telefono')}
            </div>
            <div className="frow">{f('iban', 'IBAN (compare nelle fatture pagate con bonifico)')}{f('intestazione_documenti', 'Intestazione dei documenti da firmare')}</div>
          </div>
          <div className="card-h" style={{ borderTop: '1px solid var(--line-soft)' }}><h2>Fatturazione</h2></div>
          <div className="card-b">
            <div className="frow r4">
              {f('serie_fattura', 'Serie numerazione')}
              {f('imposta_nome', 'Imposta (Ceuta: IPSI)')}
              <div><label className="fld" htmlFor="imposta_aliquota">Aliquota %</label><input id="imposta_aliquota" name="imposta_aliquota" className="fin" inputMode="decimal" defaultValue={String(s?.imposta_aliquota ?? 0)} /></div>
              <div><label className="fld" htmlFor="fatturazione_dal">Fatturiamo le rate pagate dal</label><input id="fatturazione_dal" name="fatturazione_dal" type="date" className="fin" defaultValue={s?.fatturazione_dal ?? '2027-01-01'} /></div>
            </div>
            <label className="fld" htmlFor="nota_fattura">Nota in fondo alla fattura (es. esenzione o dicitura richiesta dal gestor)</label>
            <textarea id="nota_fattura" name="nota_fattura" className="fin" defaultValue={s?.nota_fattura ?? ''} />
            <p className="hint">Aliquota IPSI ed eventuale dicitura di esenzione per la formazione vanno confermate con il gestor prima della prima fattura. Le fatture già emesse non cambiano: conservano i dati del momento dell&apos;emissione.</p>
            <div style={{ marginTop: 14 }}><SubmitButton pendingText="Salvo…">Salva dati società</SubmitButton></div>
          </div>
        </form>

        <section className="card" style={{ marginTop: 18 }}>
          <div className="card-h"><h2>Team e accessi</h2></div>
          <table className="tbl">
            <thead><tr><th>Persona</th><th>Ruolo</th><th>Stato</th><th /></tr></thead>
            <tbody>
              {(team ?? []).map((u) => (
                <tr key={u.id}>
                  <td><b>{u.nome}</b><div className="muted" style={{ fontSize: 12 }}>{u.email}</div></td>
                  <td>{u.ruolo === 'admin' ? <Badge tone="gold">Amministrazione</Badge> : <Badge tone="muted">Tutor</Badge>}</td>
                  <td>{u.attivo ? <Badge tone="good">Attivo</Badge> : <Badge tone="crit">Disattivato</Badge>}</td>
                  <td>{u.id !== user.id && (
                    <form action={aggiornaUtente} className="inline-form">
                      <input type="hidden" name="id" value={u.id} />
                      <select className="fin sm" name="ruolo" defaultValue={u.ruolo} aria-label="Ruolo"><option value="tutor">Tutor</option><option value="admin">Amministrazione</option></select>
                      <label className="check" style={{ margin: 0 }}><input type="checkbox" name="attivo" defaultChecked={u.attivo} /> attivo</label>
                      <button className="btn sm" type="submit">Aggiorna</button>
                    </form>
                  )}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <form className="card-b" action={invitaUtente} style={{ borderTop: '1px solid var(--line-soft)' }}>
            <b>Aggiungi una persona</b>
            <div className="frow r4">
              <div><label className="fld" htmlFor="inv_nome">Nome</label><input id="inv_nome" name="nome" className="fin" /></div>
              <div><label className="fld" htmlFor="inv_email">Email</label><input id="inv_email" name="email" type="email" className="fin" required /></div>
              <div><label className="fld" htmlFor="inv_pw">Password provvisoria</label><input id="inv_pw" name="password" className="fin" minLength={8} required /></div>
              <div><label className="fld" htmlFor="inv_ruolo">Ruolo</label><select id="inv_ruolo" name="ruolo" className="fin" defaultValue="tutor"><option value="tutor">Tutor</option><option value="admin">Amministrazione</option></select></div>
            </div>
            <p className="hint">Le tutor vedono solo le studentesse che hanno iscritto e i loro link di firma: niente conti, fatture o impostazioni.</p>
            <div style={{ marginTop: 12 }}><SubmitButton pendingText="Creo…">Crea account</SubmitButton></div>
          </form>
        </section>
      </div>
    </>
  );
}
