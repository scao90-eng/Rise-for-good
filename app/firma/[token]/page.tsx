import type { Metadata } from 'next';
import { createAdminClient } from '@/lib/supabase/admin';
import { euro, dataLunga, metodoLabel } from '@/lib/format';
import { etichettaRata } from '@/lib/rate';
import { CONSENSO_DATI, CONFERMA, modelloDi, type DatiPresaVisione } from '@/lib/pdf/presaVisione';
import FirmaForm from './FirmaForm';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Presa visione — LUCE', robots: { index: false, follow: false } };

function Avviso({ titolo, testo }: { titolo: string; testo: string }) {
  return (
    <main className="pub"><div className="pub-card">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="pub-logo" src="/luce-logo.jpg" alt="LUCE" />
      <h1 className="pub-title">{titolo}</h1>
      <p className="pub-sub">{testo}</p>
    </div></main>
  );
}

export default async function FirmaPage({ params }: { params: { token: string } }) {
  const admin = createAdminClient();
  if (!admin || !/^[a-f0-9]{48}$/.test(params.token)) return <Avviso titolo="Link non valido" testo="Controlla di aver copiato il link completo o chiedine uno nuovo a chi ti ha iscritto." />;
  const { data: doc } = await admin.from('documenti').select('id, stato, dati, firmato_il, persona_id').eq('token', params.token).maybeSingle();
  if (!doc) return <Avviso titolo="Link non valido" testo="Controlla di aver copiato il link completo o chiedine uno nuovo a chi ti ha iscritto." />;
  if (doc.stato === 'firmato') return <Avviso titolo="Documento già firmato ✓" testo="Grazie! La tua presa visione è già stata firmata e salvata. Se ti serve una copia, chiedila a chi ti ha iscritto." />;
  if (doc.stato !== 'da_firmare') return <Avviso titolo="Link non più attivo" testo="Questo link è stato sostituito da uno più recente. Chiedi quello aggiornato a chi ti ha iscritto." />;

  const d = doc.dati as DatiPresaVisione;
  const m = modelloDi(d);
  const titolo = m.titolo.charAt(0).toUpperCase() + m.titolo.slice(1).toLowerCase();
  const nRate = d.rate.filter((r) => r.numero > 0).length;
  return (
    <main className="pub">
      <div className="pub-card wide">
        {m.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="pub-logo" src="/luce-logo.jpg" alt="LUCE Danza Somatica e Terapeutica" />
        ) : (
          d.attivita && <p className="pub-brand">{d.attivita}</p>
        )}
        <h1 className="pub-title">{titolo}</h1>
        {m.sottotitolo && <p className="pub-sub">{m.sottotitolo}</p>}

        <div className="doc-text">
          <h3>Ciao{d.nome ? ` ${d.nome.split(' ')[0]}` : ''} 🌿</h3>
          <p>Leggi con calma il riepilogo e le condizioni, poi firma in fondo con il dito o con il mouse. Riceverai subito la tua copia in PDF.</p>

          <h3>Il tuo percorso</h3>
          <dl className="dl">
            <dt>Corso</dt><dd>{d.percorso}</dd>
            {d.edizione && <><dt>Inizio</dt><dd>{d.edizione}</dd></>}
            {d.durata && <><dt>Durata</dt><dd>{d.durata}</dd></>}
            {d.modalita && <><dt>Modalità</dt><dd>{d.modalita}</dd></>}
            <dt>Costo totale</dt><dd><b>{euro(d.totale)}</b></dd>
            <dt>Pagamento</dt><dd>{d.metodo_testo || metodoLabel(d.metodo)} · {nRate} {nRate === 1 ? 'rata' : 'rate'}</dd>
          </dl>
          <table className="tbl" style={{ marginTop: 12 }}>
            <thead><tr><th>Voce</th><th>Scadenza</th><th className="num">Importo</th></tr></thead>
            <tbody>{d.rate.map((r) => <tr key={r.numero}><td>{etichettaRata(r.numero)}</td><td>{r.scadenza ? dataLunga(r.scadenza) : '—'}</td><td className="num">{euro(r.importo)}</td></tr>)}</tbody>
          </table>

          <h3>Condizioni</h3>
          <div className="doc-scroll">
            {m.riservatezza.length > 0 && <>
              <p><b>Nota di Riservatezza e Impegno alla Non Divulgazione</b></p>
              {m.riservatezza.map((t, i) => <p key={i} style={t.startsWith('•') ? { paddingLeft: 12, margin: 0 } : undefined}>{t}</p>)}
            </>}
            <p style={{ marginTop: 12 }}><b>Condizioni Generali</b></p>
            {m.condizioni.map((c, i) => (c.testo ? <p key={i}>{c.titolo && <b>{c.titolo} </b>}{c.testo}</p> : <p key={i} style={{ marginTop: 10 }}><b>{c.titolo}</b></p>))}
            <p style={{ marginTop: 12 }}><b>Consenso al Trattamento dei Dati Personali</b></p>
            <p>{CONSENSO_DATI}</p>
            <p><b>Conferma Presa Visione</b></p>
            <p>{CONFERMA}</p>
          </div>
        </div>

        <FirmaForm token={params.token} nome={d.nome} aperto={Boolean(d.aperto && !doc.persona_id)} />
      </div>
    </main>
  );
}
