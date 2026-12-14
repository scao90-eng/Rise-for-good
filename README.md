# LUCE · Gestionale

Un unico strumento per **RISE FOR GOOD S.L.** che sostituisce i due vecchi tool Lovable
(Luce Dance Hub ed Editor presa visione):

- **Studentesse**: anagrafica unica, iscrizione al percorso, piano rate modificabile.
- **Presa visione**: il link di firma parte da solo all'iscrizione. Si manda su WhatsApp e si firma dal telefono. Il PDF firmato viene salvato.
- **Pagamenti**: rate scadute e in scadenza. "Segna pagata" emette la fattura in automatico.
- **Fatture**: numerazione progressiva automatica (`F-2027/0001`), intestate alla società, in spagnolo. Si annullano ma non si cancellano.
- **Conto economico**: entrate, spese della società e dividendi (le spese personali non ci sono più).
- **Assistente Claude**: domande sui numeri ("chi è in ritardo?", "quanto incassiamo a febbraio?").
- **Ruoli**: *admin* (tutto) e *tutor* (vede solo le sue studentesse e i suoi documenti).

Stack: Next.js 14 · Supabase (Postgres, Auth, Storage, RLS) · pdf-lib · Claude API. Deploy su Vercel.

## Messa in funzione (una volta sola)

1. **Supabase**: crea un nuovo progetto (regione EU). In *SQL Editor* incolla ed esegui `supabase/schema.sql`. Lo script si può rilanciare senza danni.
2. **Auth**: in *Authentication → Sign In / Providers* disattiva "Allow new users to sign up": gli utenti li invita l'admin dal gestionale.
3. **Primo admin**: in *Authentication → Users → Add user* crea il tuo utente. Poi esegui la query in fondo a `schema.sql` (promuovi ad admin) con la tua email.
4. **Vercel**: importa il repository e imposta le variabili di `.env.example`:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (Supabase → Project Settings → API);
   - `ANTHROPIC_API_KEY` (console.anthropic.com), per l'assistente;
   - `NEXT_PUBLIC_APP_URL`: l'indirizzo pubblico (es. `https://gestionale.luce...`), usato nei link di firma.
5. **Nel gestionale**:
   - *Società e team*: controlla i dati, inserisci il **NIF** appena assegnato e l'IBAN, e invita le tutor;
   - *Percorsi*: crea il primo percorso (es. "LUCE · Marzo 2027").
6. **Con la gestoria**: conferma l'imposta (a Ceuta è l'**IPSI**, non l'IVA) e l'aliquota, oppure l'esenzione per la formazione. Si impostano in *Società e team*.

Le fatture partono dalla data "Fatturiamo dal" (default 1/1/2027). I pagamenti precedenti si registrano ma non generano fattura della società, perché li fatturava Marta.

## Importare i dati dal vecchio Luce Dance Hub

```bash
OLD_SUPABASE_URL=... OLD_SERVICE_KEY=... NEW_SUPABASE_URL=... NEW_SERVICE_KEY=... PERCORSO_ID=... npm run import:legacy
```

Prima gira in prova e mostra cosa farebbe. Aggiungi `-- --scrivi` per importare davvero. Importa studentesse e rate (anche gli accordi personalizzati) e salta i nomi già presenti. Le vecchie fatture di Marta restano nell'archivio del vecchio strumento.

## Sviluppo

```bash
npm install
cp .env.example .env.local   # e compila i valori
npm run dev
```

`npm run typecheck` · `npm run build`
