import Link from 'next/link';
import { redirect } from 'next/navigation';
import PageHeader from '@/components/PageHeader';
import Flash from '@/components/Flash';
import { BadgeRata } from '@/components/Badge';
import { requireSession } from '@/lib/session';
import { euro, data, oggi, addGiorni, meseInizio, nomeMese, metodoLabel } from '@/lib/format';
import { etichettaRata } from '@/lib/rate';
import { RATA_CON_PERSONA, type RataConPersona, percorsoLabel } from '@/lib/queries';
import { segnaPagata } from '@/lib/actions/rate';
import { fatturaDaRata } from '@/lib/actions/fatture';

export const metadata = { title: 'Oggi' };

export default async function OggiPage({ searchParams }: { searchParams: { ok?: string; error?: string } }) {
  const { supabase, profilo, isAdmin } = await requireSession();
  if (!isAdmin) redirect('/studentesse');

  const today = oggi();
  const inizioMese = meseInizio(today);
  const [aperteRes, pagateMeseRes, entrateMeseRes, docRes, socRes] = await Promise.all([
    supabase.from('rate').select(RATA_CON_PERSONA).is('pagata_il', null).lte('scadenza', addGiorni(today, 30))
      .neq('iscrizioni.stato', 'ritirata').order('scadenza'),
    supabase.from('rate').select(RATA_CON_PERSONA).gte('pagata_il', addGiorni(today, -60)).order('pagata_il', { ascending: false }),
    supabase.from('movimenti').select('importo').eq('tipo', 'entrata').gte('data', inizioMese),
    supabase.from('documenti').select('id, titolo, created_at, persone(id, nome)').eq('stato', 'da_firmare').order('created_at').limit(8),
    supabase.from('societa').select('fatturazione_dal, nif').eq('id', 1).single(),
  ]);
  const aperte = (aperteRes.data ?? []) as unknown as RataConPersona[];
  const pagateRecenti = (pagateMeseRes.data ?? []) as unknown as RataConPersona[];
  const scadute = aperte.filter((r) => r.scadenza && r.scadenza < today);
  const prossime = aperte.filter((r) => r.scadenza && r.scadenza >= today);
  const fatturazioneDal = socRes.data?.fatturazione_dal ?? '2027-01-01';
  const senzaFattura = pagateRecenti.filter((r) => r.pagata_il! >= fatturazioneDal && (!r.fatture || r.fatture.annullata));

  const incassatoMese = pagateRecenti.filter((r) => r.pagata_il! >= inizioMese).reduce((a, r) => a + Number(r.importo), 0)
    + (entrateMeseRes.data ?? []).reduce((a, m) => a + Number(m.importo), 0);
  const totScaduto = scadute.reduce((a, r) => a + Number(r.importo), 0);
  const prossimi30 = prossime.reduce((a, r) => a + Number(r.importo), 0);
  const ora = new Date().toLocaleString('it-IT', { timeZone: 'Europe/Madrid', hour: 'numeric', hour12: false });
  const saluto = Number(ora) < 13 ? 'Buongiorno' : Number(ora) < 18 ? 'Buon pomeriggio' : 'Buonasera';

  const back = '/oggi';
  const rigaRata = (r: RataConPersona, azione: 'paga' | 'fattura') => (
    <li key={r.id}>
      <div className="who">
        <Link className="row-link" href={`/studentesse/${r.iscrizioni.persone.id}`}><b>{r.iscrizioni.persone.nome}</b></Link>
        <small>{etichettaRata(r.numero)} · {percorsoLabel(r.iscrizioni.percorsi)} · {azione === 'paga' ? `scade ${data(r.scadenza)}` : `pagata ${data(r.pagata_il)}`}</small>
      </div>
      {azione === 'paga' && <BadgeRata r={r} />}
      <span className="amt">{euro(r.importo)}</span>
      {azione === 'paga' ? (
        <form action={segnaPagata} className="inline-form">
          <input type="hidden" name="id" value={r.id} />
          <input type="hidden" name="back" value={back} />
          <input type="hidden" name="metodo" value={r.iscrizioni.metodo} />
          <input type="hidden" name="fattura" value="on" />
          <button className="btn sm" type="submit" title={`Registra pagamento oggi (${metodoLabel(r.iscrizioni.metodo)}) ed emetti la fattura`}>Pagata ✓</button>
        </form>
      ) : (
        <form action={fatturaDaRata}>
          <input type="hidden" name="id" value={r.id} />
          <input type="hidden" name="back" value={back} />
          <button className="btn sm" type="submit">Emetti fattura</button>
        </form>
      )}
    </li>
  );

  return (
    <>
      <PageHeader title={`${saluto}, ${(profilo.nome || '').split(' ')[0]}`} sub={`${data(today, { weekday: 'long', day: 'numeric', month: 'long' })} · ecco cosa serve oggi`}>
        <Link className="btn pri" href="/studentesse/nuova">+ Nuova iscrizione</Link>
      </PageHeader>
      <div className="wrap">
        <Flash searchParams={searchParams} />
        {!socRes.data?.nif && (
          <div className="banner info">Manca il NIF di RISE FOR GOOD S.L.: appena lo avete, inseritelo in <Link href="/impostazioni"><u>Società e team</u></Link> così compare nelle fatture.</div>
        )}
        <div className="grid g4">
          <div className="card kpi gold"><div className="lab">Incassato a {nomeMese(today)}</div><div className="val">{euro(incassatoMese)}</div><div className="note">rate + altre entrate</div></div>
          <div className={`card kpi ${totScaduto > 0 ? 'crit' : 'good'}`}><div className="lab">Scaduto da recuperare</div><div className="val">{euro(totScaduto)}</div><div className="note">{scadute.length} {scadute.length === 1 ? 'rata' : 'rate'} in ritardo</div></div>
          <div className="card kpi"><div className="lab">In arrivo nei prossimi 30 giorni</div><div className="val">{euro(prossimi30)}</div><div className="note">{prossime.length} rate</div></div>
          <div className="card kpi"><div className="lab">Firme in attesa</div><div className="val">{docRes.data?.length ?? 0}</div><div className="note">prese visione da firmare</div></div>
        </div>

        <div className="grid g2" style={{ marginTop: 18 }}>
          <section className="card">
            <div className="card-h"><h2>Rate scadute</h2><div className="sp" /><Link className="btn sm" href="/pagamenti?f=scadute">Tutte</Link></div>
            {scadute.length ? <ul className="list">{scadute.slice(0, 8).map((r) => rigaRata(r, 'paga'))}</ul> : <div className="empty">Nessuna rata in ritardo. ✨</div>}
          </section>
          <section className="card">
            <div className="card-h"><h2>In scadenza</h2><div className="sp" /><Link className="btn sm" href="/pagamenti?f=prossime">Tutte</Link></div>
            {prossime.length ? <ul className="list">{prossime.slice(0, 8).map((r) => rigaRata(r, 'paga'))}</ul> : <div className="empty">Nessuna rata nei prossimi 30 giorni.</div>}
          </section>
          <section className="card">
            <div className="card-h"><h2>Pagate senza fattura</h2></div>
            {senzaFattura.length ? <ul className="list">{senzaFattura.slice(0, 8).map((r) => rigaRata(r, 'fattura'))}</ul> : <div className="empty">Tutte le rate pagate hanno la loro fattura.</div>}
          </section>
          <section className="card">
            <div className="card-h"><h2>Firme in attesa</h2><div className="sp" /><Link className="btn sm" href="/documenti">Tutti</Link></div>
            {docRes.data?.length ? (
              <ul className="list">
                {docRes.data.map((d) => {
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const p = d.persone as any;
                  return (
                    <li key={d.id}>
                      <div className="who">
                        {p ? <Link className="row-link" href={`/studentesse/${p.id}`}><b>{p.nome}</b></Link> : <Link className="row-link" href="/link"><b>Link di iscrizione aperto</b></Link>}
                        <small>{d.titolo} · inviato {data(d.created_at.slice(0, 10))}</small>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : <div className="empty">Nessun documento in attesa di firma.</div>}
          </section>
        </div>
      </div>
    </>
  );
}
