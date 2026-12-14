import { Scrittore } from './scrittore';
import { euro, dataLunga, metodoLabel } from '@/lib/format';
import { etichettaRata } from '@/lib/rate';

// Condizioni "congelate" nel documento al momento della creazione del link:
// la pagina di firma e il PDF firmato mostrano esattamente gli stessi termini.
export type DatiPresaVisione = {
  nome: string;
  email: string;
  telefono?: string | null;
  percorso: string;
  edizione: string;
  durata: string;
  modalita: string;
  totale: number;
  metodo: string;
  rate: { numero: number; importo: number; scadenza: string | null }[];
  intestazione: string;
  // Dall'introduzione delle attività (LUCE, Bootcamp…): modello del documento congelato.
  // Se mancano, è un documento LUCE creato prima e si usano i testi LUCE.
  attivita?: string;
  titolo?: string;
  sottotitolo?: string;
  logo?: boolean;
  riservatezza?: string[];
  condizioni?: { titolo: string; testo: string }[];
  // Testo libero del metodo (es. "Acconto con Bonifico + rate con Klarna").
  metodo_testo?: string;
  // Link aperto: i dati personali li inserisce la persona al momento della firma;
  // persona, iscrizione e rate nascono dalla firma.
  aperto?: { percorso_id: string };
};

export type ModelloDocumento = {
  titolo: string;
  sottotitolo: string;
  logo: boolean;
  riservatezza: string[];
  condizioni: { titolo: string; testo: string }[];
};

// Modello effettivo di un documento: quello congelato, oppure i testi LUCE storici.
export function modelloDi(d: DatiPresaVisione): ModelloDocumento {
  if (d.condizioni) {
    return {
      titolo: d.titolo || TITOLO_PRESA_VISIONE,
      sottotitolo: d.sottotitolo ?? '',
      logo: Boolean(d.logo),
      riservatezza: d.riservatezza ?? [],
      condizioni: d.condizioni,
    };
  }
  return {
    titolo: TITOLO_PRESA_VISIONE,
    sottotitolo: `Marta Schiabel - ${d.intestazione}`,
    logo: true,
    riservatezza: RISERVATEZZA,
    condizioni: CLAUSOLE_LUCE.map(([titolo, testo]) => ({ titolo, testo })),
  };
}

// Testo libero incollato nelle impostazioni dell'attività → paragrafi.
// Un paragrafo che inizia con "# " diventa un titoletto in grassetto.
export function condizioniDaTesto(testo: string): { titolo: string; testo: string }[] {
  return testo
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => (p.startsWith('# ') ? { titolo: p.slice(2).trim(), testo: '' } : { titolo: '', testo: p.replace(/\n/g, ' ') }));
}

export type FirmaPresaVisione = {
  firmaDataUrl: string;
  luogo: string;
  firmatoIl: Date;
  codiceFiscale?: string;
  residenza?: string;
};

export const TITOLO_PRESA_VISIONE = 'PRESA VISIONE E CONFERMA ISCRIZIONE';

export const RISERVATEZZA = [
  'Con la presente, Marta Schiabel - titolare e responsabile del percorso LUCE - ti chiede di rispettare la riservatezza delle informazioni ricevute in merito al percorso LUCE, in particolare relativamente a:',
  '• la quota di iscrizione,',
  '• eventuali agevolazioni personali,',
  '• e le modalità di pagamento concordate.',
  "Tali condizioni sono strettamente personali, confidenziali e non trasferibili. Accettando di partecipare al percorso, ti impegni a non condividere queste informazioni con altre partecipanti o con terzi, in nessuna forma (orale, scritta, digitale).",
  "Questo impegno alla non divulgazione tutela l'integrità del percorso e il rispetto delle relazioni costruite all'interno della Scuola LUCE.",
  'Grazie per custodire con cura ciò che ti è stato affidato.',
];

export const CONSENSO_DATI =
  'Ai sensi del Regolamento Generale sulla Protezione dei Dati (GDPR), autorizzo il trattamento dei miei dati personali per finalità amministrative e organizzative legate alla formazione.';

export const CONFERMA =
  'Con la firma di questo documento, confermo di aver preso visione delle informazioni relative al corso, di accettare le condizioni sopra elencate e di riconoscere il pagamento effettuato.';

export async function generaPresaVisione(d: DatiPresaVisione, firma?: FirmaPresaVisione): Promise<Uint8Array> {
  const m = modelloDi(d);
  const s = await Scrittore.crea();
  if (m.logo) await s.logo(130);
  s.testo(m.titolo.toUpperCase(), { size: 16, bold: true, gap: 4 });
  if (m.sottotitolo) s.testo(m.sottotitolo, { size: 10, italic: true, gap: 16 });
  else s.y -= 12;

  s.testo(m.logo ? 'Dati della Partecipante' : 'Dati del Partecipante', { size: 12, bold: true, gap: 8 });
  s.testo(`Nome e Cognome: ${d.nome}`);
  s.testo(`Indirizzo Email: ${d.email}`);
  if (d.telefono) s.testo(`Numero di Telefono: ${d.telefono}`);
  if (firma?.codiceFiscale) s.testo(`Codice fiscale / documento: ${firma.codiceFiscale}`);
  if (firma?.residenza) s.testo(`Residenza: ${firma.residenza}`);
  s.y -= 8;

  s.testo('Informazioni sul Corso', { size: 12, bold: true, gap: 8 });
  s.testo(`Titolo del Corso: ${d.percorso}`);
  if (d.edizione) s.testo(`Inizio nel mese di: ${d.edizione}`);
  if (d.modalita) s.testo(`Modalità di Erogazione: ${d.modalita}`);
  if (d.durata) s.testo(`Durata: ${d.durata}`);
  s.testo(`Costo Totale del Corso: ${euro(d.totale)}`);
  const nRate = d.rate.filter((r) => r.numero > 0).length;
  s.testo(`Metodo di Pagamento: ${d.metodo_testo || metodoLabel(d.metodo)} - Numero rate: ${nRate}`);
  if (d.rate.length) {
    s.testo('Scadenze dei pagamenti:', { bold: true, gap: 2 });
    for (const r of d.rate) {
      s.testo(`• ${etichettaRata(r.numero)}: ${r.scadenza ? dataLunga(r.scadenza) : '—'} — ${euro(r.importo)}`, { indent: 12, gap: 2 });
    }
    const tot = d.rate.reduce((a, r) => a + Number(r.importo), 0);
    s.testo(`Totale: ${euro(tot)}`, { bold: true, indent: 12 });
  }
  s.y -= 10;

  if (m.riservatezza.length) {
    s.testo('Nota di Riservatezza e Impegno alla Non Divulgazione', { size: 12, bold: true, gap: 8 });
    m.riservatezza.forEach((t, i) => s.testo(t, { indent: t.startsWith('•') ? 12 : 0, gap: i === m.riservatezza.length - 1 ? 14 : 6 }));
  }

  s.testo('Condizioni Generali', { size: 12, bold: true, gap: 8 });
  for (const c of m.condizioni) {
    if (!c.testo) s.testo(c.titolo, { bold: true, gap: 6 });
    else s.testo(c.titolo ? `${c.titolo} ${c.testo}` : c.testo, { gap: 8 });
  }

  s.y -= 6;
  s.testo('Consenso al Trattamento dei Dati Personali', { size: 12, bold: true, gap: 8 });
  s.testo(CONSENSO_DATI, { gap: 14 });
  s.testo('Conferma Presa Visione', { size: 12, bold: true, gap: 8 });
  s.testo(CONFERMA, { gap: 24 });

  s.spazio(60);
  s.testo(`Nome e Cognome: ${d.nome}`, { gap: 18 });
  if (firma) {
    const quando = firma.firmatoIl.toLocaleString('it-IT', { timeZone: 'Europe/Madrid' });
    s.testo(`Luogo e data: ${firma.luogo || '—'}, ${firma.firmatoIl.toLocaleDateString('it-IT', { timeZone: 'Europe/Madrid' })}`, { gap: 12 });
    s.testo('Firma:', { gap: 6 });
    await s.firma(firma.firmaDataUrl);
    s.testo(d.nome, { size: 9, italic: true, gap: 12 });
    s.testo(
      `Documento sottoscritto in data ${quando} tramite firma elettronica semplice. ` +
        'La sottoscrizione è riferita in modo inequivocabile al presente documento, alle condizioni in esso contenute e alla persona identificata nel modulo.',
      { size: 8, italic: true, gap: 4 },
    );
  } else {
    s.testo('Data: ____________________      Firma: ______________________________');
  }
  return s.salva();
}

// Testo delle Condizioni Generali: identico alla presa visione in uso fino a dicembre 2026.
export const CLAUSOLE_LUCE: Array<[string, string]> = 
[
    [
      "1. Accesso e Proprietà Intellettuale.",
      "La partecipante avrà accesso ai materiali didattici per tutta la durata del corso. Le registrazioni saranno disponibili per revisione personale, ma non è consentito condividerle con terze parti. Tutti i contenuti, inclusi video, materiali e pratiche, sono di proprietà esclusiva di Marta Schiabel - titolare del percorso LUCE Danza Somatica e Terapeutica©. È vietata la riproduzione, distribuzione o utilizzo per scopi diversi dall'apprendimento personale senza autorizzazione scritta.",
    ],
    [
      "2. Certificazione e Validità.",
      "Al termine del corso, dopo la consegna del progetto finale, sarà rilasciata una certificazione dall'IPHM (International Practitioners of Holistic Medicine) che consente alle partecipanti di dichiarare la propria formazione olistica. La certificazione non equivale a un titolo accademico o sanitario e non abilita a operare in contesti clinici. È responsabilità della partecipante verificare la normativa vigente per l'utilizzo delle competenze acquisite.",
    ],
    [
      "3. Partecipazione e Recupero.",
      "La partecipazione alle lezioni live è fortemente raccomandata. In caso di assenza, le registrazioni saranno disponibili per il recupero. Non sono previsti recuperi individuali. La certificazione sarà rilasciata solo dopo la visione completa del corso e il completamento del progetto finale.",
    ],
    [
      "4. Politica di Rimborso e Recesso.",
      "Il percorso non è rimborsabile. In caso di recesso anticipato, il saldo delle rate rimane comunque dovuto. Non saranno effettuate valutazioni esterne o richieste di rimborso. Eventuali richieste eccezionali saranno valutate esclusivamente dalla titolare.",
    ],
    [
      "5. Impegno e Comportamento.",
      "Il corso richiede un impegno regolare per beneficiare appieno dei contenuti. È richiesto un comportamento rispettoso verso la docente, le partecipanti e i materiali. Comportamenti offensivi o non conformi agli standard etici del percorso LUCE Danza Somatica e Terapeutica© possono comportare l'esclusione senza rimborso.",
    ],
    [
      "6. Responsabilità e Sicurezza.",
      "La partecipante è responsabile del proprio benessere durante le attività. Marta Schiabel declina ogni responsabilità per infortuni derivanti da un uso improprio delle pratiche o dal mancato rispetto delle indicazioni fornite. È responsabilità della partecipante svolgere le pratiche in un ambiente sicuro e, in caso di dubbi sulla propria idoneità fisica o emotiva, consultare un medico o uno psicoterapeuta. Inoltre, qualora la partecipante trasmetta o proponga le pratiche apprese ad altre persone, lo farà sotto la propria esclusiva responsabilità. Marta Schiabel non può essere ritenuta responsabile per eventuali effetti negativi o danni fisici, emotivi o psicologici subiti da terzi in seguito a un utilizzo non supervisionato, scorretto o non autorizzato dei contenuti del percorso.",
    ],
    [
      "7. Modifiche e Forza Maggiore.",
      "Marta Schiabel si riserva il diritto di apportare modifiche a calendario, contenuti o modalità del corso, garantendo il rispetto del percorso concordato e degli obiettivi formativi. In caso di eventi imprevisti (es. emergenze sanitarie, disastri naturali), si impegna a trovare soluzioni adeguate, ma non è responsabile per ritardi o interruzioni al di fuori del proprio controllo.",
    ],
    [
      "8. Ambiti di Applicazione e Responsabilità d'Uso.",
      "Le pratiche apprese durante il percorso LUCE sono destinate a essere utilizzate nel rispetto della formazione, abilitazione e competenza professionale individuale. Il corso fornisce strumenti per facilitare esperienze di danza terapeutica a orientamento olistico e somatico, ma non costituisce abilitazione a operare in ambito clinico, sanitario o psicologico. Chi desidera integrare le pratiche di LUCE in tali contesti è tenuto a possedere già le qualifiche richieste dalla normativa vigente, e ad agire nel rispetto del proprio codice deontologico e del proprio ambito professionale. È responsabilità della partecipante utilizzare e proporre le pratiche acquisite con consapevolezza e integrità, tutelando sé stessa e chi ne riceve l'esperienza.",
    ],
    [
      "9. Accessibilità Tecnologica.",
      "La partecipante è responsabile di disporre di una connessione internet stabile e di un dispositivo idoneo (PC, tablet o smartphone). Marta Schiabel non è responsabile per problemi tecnici legati a dispositivi o connessioni non adeguate.",
    ],
    [
      "10. Politica di Comunicazione.",
      "Per richieste o supporto, è possibile contattare i referenti del percorso tramite email (istitutointluce@gmail.com) o WhatsApp (+39 3518738752). Le risposte saranno fornite entro 48 ore lavorative.",
    ],
    [
      "11. Consulenze Individuali e Call di Vendita Etica.",
      "Durante il percorso LUCE sono incluse tre consulenze individuali con Marta Schiabel e una call dedicata alla vendita etica con Sonny Caovilla. Per accedere alle consulenze è necessario essere in regola e allineate con il piano di pagamento pattuito nel presente contratto. È importante sapere che le consulenze vanno utilizzate entro gli otto mesi di durata del percorso. Le date e gli orari dipendono dalla disponibilità della docente e dei coach coinvolti, quindi è consigliabile prendersi per tempo e non aspettare l'ultimo momento per fissarle. Se, per qualsiasi motivo, non puoi partecipare alla consulenza già prenotata, è necessario avvisare almeno 24 ore prima. In caso contrario, la sessione verrà considerata come usufruita e non sarà possibile recuperarla. Queste regole servono a tutelare l'impegno reciproco e la qualità del tempo condiviso.",
    ],
    [
      "12. Sospensione dell'erogazione in caso di irregolarità nei pagamenti.",
      "La partecipazione al percorso LUCE prevede un impegno reciproco basato sulla fiducia e sul rispetto dei tempi concordati. In caso di mancato pagamento nei tempi stabiliti, l'erogazione dei contenuti verrà sospesa fino alla regolarizzazione della quota. Questo include l'accesso alle lezioni in diretta, alle registrazioni, alle dispense, agli approfondimenti, così come la possibilità di prenotare o svolgere le consulenze individuali. Le ore di lezione in diretta eventualmente perse durante tale sospensione non saranno recuperabili, né potranno essere oggetto di rimborso, compensazione o posticipo. Una volta completato il pagamento, sarà nuovamente possibile accedere a tutto il materiale e riprendere regolarmente il proprio percorso.",
    ],
    [
      "13. Uso del Nome LUCE e Dichiarazioni Pubbliche.",
      "Il nome \"LUCE Danza Somatica e Terapeutica©\" è tutelato e rappresenta un percorso originale ideato da Marta Schiabel. È vietato utilizzare il nome LUCE o riferirsi al Metodo LUCE Danza Somatica e Terapeutica per promuovere attività proprie, prodotti o servizi, qualora le conoscenze o le pratiche proposte non siano state effettivamente acquisite nel percorso ufficiale. È invece consentito dichiarare apertamente di essersi formata/o nel Metodo LUCE Danza Somatica e Terapeutica, a condizione che tale affermazione sia veritiera e non fuorviante, e che venga utilizzata per contestualizzare o valorizzare il proprio percorso personale e professionale, non per presentarsi come formatrice autorizzata del metodo. In nessun caso è autorizzato l'uso del nome LUCE Danza Somatica e Terapeutica© per proporre percorsi formativi autonomi, rilasciare certificazioni, o creare progetti che possano essere confusi con la Scuola LUCE o con il metodo originale.",
    ],
];
