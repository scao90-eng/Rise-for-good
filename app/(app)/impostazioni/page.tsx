import PageHeader from '@/components/PageHeader';
import Flash from '@/components/Flash';
import Badge from '@/components/Badge';
import SubmitButton from '@/components/SubmitButton';
import { requireAdmin } from '@/lib/session';
import { salvaSocieta, invitaUtente, aggiornaUtente } from '@/lib/actions/impostazioni';

export const metadata = { title: 'Società e team' };

export default async function ImpostazioniPage({ searchParams }: { searchParams: { ok?: string; error?: string } }) {
  const { supabase, user } = await requireAdmin();
  const [{ data: s }, { data: team }, { data: attivita }, { data: assegnazioni }] = await Promise.all([
    supabase.from('societa').select('*').eq('id', 1).single(),
    supabase.from('profili').select('*').order('created_at'),
    supabase.from('attivita').select('id, nome, ha_iscrizioni').eq('attiva', true).order('ordine'),
    supabase.from('collaboratori_attivita').select('profilo_id, attivita_id'),
  ]);
  const conIscrizioni = (attivita ?? []).filter((a) => a.ha_iscrizioni);
  const assegnate = (id: string) => new Set((assegnazioni ?? []).filter((x) => x.profilo_id === id).map((x) => x.attivita_id));
  const sceltaAttivita = (prefix: string, sel: Set<string>) => (
    <div className="checks">
      {conIscrizioni.map((a) => (
        <label key={a.id} className="check" style={{ margin: 0 }}>
          <input type="checkbox" name="attivita" value={a.id} defaultChecked={sel.has(a.id)} id={`${prefix}-${a.id}`} /> {a.nome}
        </label>
      ))}
    </div>
  );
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
            <div className="frow">{f('iban', 'IBAN (compare nelle fatture pagate con bonifico)', { full: true })}</div>
          </div>
          <div className="card-h" style={{ borderTop: '1px solid var(--line-soft)' }}><h2>Fatturazione</h2></div>
          <div className="card-b">
            <div className="frow r4">
              {f('serie_fattura', 'Serie numerazione')}
              {f('imposta_nome', 'Imposta (vuoto se non si applica)')}
              <div><label className="fld" htmlFor="imposta_aliquota">Aliquota %</label><input id="imposta_aliquota" name="imposta_aliquota" className="fin" inputMode="decimal" defaultValue={String(s?.imposta_aliquota ?? 0)} /></div>
              <div><label className="fld" htmlFor="fatturazione_dal">Fatturiamo le rate pagate dal</label><input id="fatturazione_dal" name="fatturazione_dal" type="date" className="fin" defaultValue={s?.fatturazione_dal ?? '2027-01-01'} /></div>
            </div>
            <label className="fld" htmlFor="nota_fattura">Nota in fondo alla fattura (es. esenzione o dicitura richiesta dal gestor)</label>
            <textarea id="nota_fattura" name="nota_fattura" className="fin" defaultValue={s?.nota_fattura ?? ''} />
            <p className="hint">Con aliquota 0 la fattura non mostra righe d&apos;imposta: mettete nella nota la dicitura concordata con il gestor (es. per le vendite fuori Ceuta). La numerazione è unica per tutte le attività. Le fatture già emesse non cambiano: conservano i dati del momento dell&apos;emissione.</p>
            <div style={{ marginTop: 14 }}><SubmitButton pendingText="Salvo…">Salva dati società</SubmitButton></div>
          </div>
        </form>

        <section className="card" style={{ marginTop: 18 }}>
          <div className="card-h"><h2>Team e accessi</h2></div>
          <table className="tbl">
            <thead><tr><th>Persona</th><th>Ruolo</th><th>Attività</th><th>Stato</th><th /></tr></thead>
            <tbody>
              {(team ?? []).map((u) => {
                const io = u.id === user.id;
                const form = `utente-${u.id}`;
                return (
                  <tr key={u.id}>
                    <td>
                      <input form={form} name="nome" className="fin sm" defaultValue={u.nome} aria-label="Nome" style={{ minWidth: 150 }} />
                      <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>{u.email}</div>
                    </td>
                    <td>{io
                      ? <Badge tone="gold">Amministrazione</Badge>
                      : <select form={form} className="fin sm" name="ruolo" defaultValue={u.ruolo} aria-label="Ruolo"><option value="tutor">Collaboratore</option><option value="admin">Amministrazione</option></select>}
                    </td>
                    <td>{u.ruolo === 'admin'
                      ? <span className="muted">tutte</span>
                      : <div className="checks" style={{ flexDirection: 'column', gap: 4 }}>{conIscrizioni.map((a) => (
                          <label key={a.id} className="check" style={{ margin: 0 }}>
                            <input form={form} type="checkbox" name="attivita" value={a.id} defaultChecked={assegnate(u.id).has(a.id)} /> {a.nome}
                          </label>
                        ))}</div>}
                    </td>
                    <td>{io
                      ? <Badge tone="good">Attivo</Badge>
                      : <label className="check" style={{ margin: 0 }}><input form={form} type="checkbox" name="attivo" defaultChecked={u.attivo} /> attivo</label>}
                    </td>
                    <td>
                      <form id={form} action={aggiornaUtente}><input type="hidden" name="id" value={u.id} /></form>
                      <button form={form} className="btn sm" type="submit">Salva</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <form className="card-b" action={invitaUtente} style={{ borderTop: '1px solid var(--line-soft)' }}>
            <b>Aggiungi una persona</b>
            <div className="frow r4">
              <div><label className="fld" htmlFor="inv_nome">Nome</label><input id="inv_nome" name="nome" className="fin" /></div>
              <div><label className="fld" htmlFor="inv_email">Email</label><input id="inv_email" name="email" type="email" className="fin" required /></div>
              <div><label className="fld" htmlFor="inv_pw">Password provvisoria</label><input id="inv_pw" name="password" className="fin" minLength={8} required /></div>
              <div><label className="fld" htmlFor="inv_ruolo">Ruolo</label><select id="inv_ruolo" name="ruolo" className="fin" defaultValue="tutor"><option value="tutor">Collaboratore</option><option value="admin">Amministrazione</option></select></div>
            </div>
            <label className="fld">Su quali attività lavora</label>
            {sceltaAttivita('inv', new Set())}
            <p className="hint">I collaboratori possono iscrivere persone solo ai percorsi delle loro attività e vedono solo le persone che hanno iscritto e i loro link di firma: niente conti, fatture o impostazioni.</p>
            <div style={{ marginTop: 12 }}><SubmitButton pendingText="Creo…">Crea account</SubmitButton></div>
          </form>
        </section>
      </div>
    </>
  );
}
