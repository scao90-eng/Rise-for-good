import type { Metadata } from 'next';
import { signIn, resetPassword } from '@/lib/actions/auth';

export const metadata: Metadata = { title: 'Accedi' };

const ERRORS: Record<string, string> = {
  credentials: 'Email o password non corretti.',
  missing: 'Inserisci email e password.',
  config: 'Supabase non è ancora configurato: aggiungi URL e chiave nelle variabili d\'ambiente.',
  disattivo: 'Il tuo account non è attivo. Chiedi all\'amministrazione.',
};

export default function LoginPage({ searchParams }: { searchParams: { error?: string; next?: string; ok?: string } }) {
  const error = searchParams.error ? ERRORS[searchParams.error] ?? 'Accesso non riuscito.' : null;
  return (
    <main className="pub">
      <div className="pub-card">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="pub-logo" src="/luce-logo.jpg" alt="LUCE Danza Somatica e Terapeutica" />
        <h1 className="pub-title">Gestionale</h1>
        <p className="pub-sub">Studentesse, rate, fatture e documenti</p>
        {searchParams.ok === 'reset' && <div className="banner ok">Se l&apos;email è registrata, riceverai il link per reimpostare la password.</div>}
        {error && <div className="banner err" role="alert">{error}</div>}
        <form action={signIn}>
          <input type="hidden" name="next" value={searchParams.next ?? '/oggi'} />
          <label className="fld" htmlFor="email">Email</label>
          <input className="fin" id="email" name="email" type="email" autoComplete="email" required />
          <label className="fld" htmlFor="password">Password</label>
          <input className="fin" id="password" name="password" type="password" autoComplete="current-password" required />
          <button className="btn pri" style={{ width: '100%', marginTop: 18 }} type="submit">Entra</button>
        </form>
        <details className="more" style={{ marginTop: 16, textAlign: 'center' }}>
          <summary>Password dimenticata?</summary>
          <form action={resetPassword} className="copy">
            <input className="fin" name="email" type="email" placeholder="La tua email" required aria-label="Email" />
            <button className="btn sm" type="submit">Invia link</button>
          </form>
        </details>
        <p className="hint" style={{ textAlign: 'center', marginTop: 14 }}>Gli account sono creati dall&apos;amministrazione.</p>
      </div>
    </main>
  );
}
