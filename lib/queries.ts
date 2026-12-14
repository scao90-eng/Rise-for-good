// Select riutilizzabili e tipi delle righe con relazioni.
export const RATA_CON_PERSONA =
  'id, iscrizione_id, numero, importo, scadenza, pagata_il, metodo, note, iscrizioni!inner(id, metodo, stato, persona_id, persone!inner(id, nome, telefono, email), percorsi(nome, edizione)), fatture(id, serie, anno, numero, annullata)';

export type RataConPersona = {
  id: string; iscrizione_id: string; numero: number; importo: number; scadenza: string | null;
  pagata_il: string | null; metodo: string | null; note: string | null;
  iscrizioni: {
    id: string; metodo: string; stato: string; persona_id: string;
    persone: { id: string; nome: string; telefono: string | null; email: string | null };
    percorsi: { nome: string; edizione: string } | null;
  };
  fatture: { id: string; serie: string; anno: number; numero: number; annullata: boolean } | null;
};

export const percorsoLabel = (p: { nome: string; edizione: string } | null | undefined) =>
  p ? `${p.nome}${p.edizione ? ' · ' + p.edizione : ''}` : '—';

export const appUrl = () => (process.env.NEXT_PUBLIC_APP_URL ?? '').replace(/\/$/, '');
export const linkFirma = (token: string) => `${appUrl()}/firma/${token}`;
