-- =====================================================================
-- Import dal vecchio Editor (documentiluce): edizioni LUCE e Supervisione
-- (Formazione Continua). Si può rieseguire: non duplica e non sovrascrive
-- quello che hai già modificato nel gestionale.
-- Da eseguire DOPO schema.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Formazione LUCE: le edizioni che c'erano su Lovable
-- ---------------------------------------------------------------------
insert into percorsi (attivita_id, nome, edizione, durata, modalita, attivo)
select a.id, 'Formazione LUCE Danza Somatica e Terapeutica©', e.edizione, '8 mesi',
       'Online Live + Accesso alle Registrazioni, alle dispense e al materiale extra nel corso degli 8 mesi della formazione.',
       true
from attivita a
cross join (values ('Settembre 2026'), ('Ottobre 2026'), ('Marzo 2027')) as e(edizione)
where a.slug = 'luce'
  and not exists (
    select 1 from percorsi p
    where p.attivita_id = a.id
      and p.nome = 'Formazione LUCE Danza Somatica e Terapeutica©'
      and p.edizione = e.edizione
  );

-- Per i nuovi link resta aperta solo Marzo 2027 (prezzo scritto a mano nel link).
-- Settembre e Ottobre 2026 restano salvate, chiuse, per le vecchie rate.
update percorsi p set attivo = false
from attivita a
where a.slug = 'luce' and p.attivita_id = a.id
  and p.edizione in ('Settembre 2026', 'Ottobre 2026') and p.attivo;

-- mese di inizio (serve anche per ordinarle: la più recente in alto)
update percorsi p set data_inizio = e.inizio::date
from attivita a, (values ('Settembre 2026', '2026-09-01'), ('Ottobre 2026', '2026-10-01'), ('Marzo 2027', '2027-03-01')) as e(edizione, inizio)
where a.slug = 'luce' and p.attivita_id = a.id and p.edizione = e.edizione and p.data_inizio is null;

-- ---------------------------------------------------------------------
-- 2) Supervisione · Formazione Continua: attività con il suo testo
-- ---------------------------------------------------------------------
insert into attivita (slug, nome, ha_iscrizioni, firma_richiesta, doc_titolo, doc_sottotitolo, logo, ordine, doc_testo)
values (
  'supervisione',
  'Supervisione · Formazione Continua',
  true, true,
  'Presa visione e accettazione',
  'Formazione Continua - Casi Studio, Pratica Guidata e Confronto Professionale',
  true, 2,
$testo$FORMATORE: RISE FOR GOOD S.L., con sede in Paseo del Revellín 25, ET Pta B, 51001 Ceuta (Spagna), di seguito il "Formatore". PARTECIPANTE: la persona i cui dati sono indicati nel presente modulo, di seguito il "Partecipante".

# Premesso che

- il Formatore organizza un percorso di formazione continua dedicato a professionisti, articolato in incontri mensili su casi studio, pratica guidata e confronto professionale, con la possibilità di ospiti esterni;

- il Partecipante ha richiesto di aderire al suddetto percorso, accettandone modalità e condizioni economiche.

TUTTO CIÒ PREMESSO, SI CONVIENE E SI STIPULA QUANTO SEGUE:

# Art. 1 - Oggetto

1.1 Il presente modulo disciplina l'adesione del Partecipante al percorso di Formazione Continua denominato "Formazione Continua - Casi Studio, Pratica Guidata e Confronto Professionale", caratterizzato dall'analisi di casi studio, da attività di pratica guidata, dal confronto professionale tra partecipanti e, a discrezione del Formatore, dalla partecipazione di ospiti esterni.

1.2 Il percorso ha la durata complessiva indicata nel riepilogo del presente modulo, a decorrere dalla data di avvio comunicata dal Formatore.

# Art. 2 - Modalità di svolgimento

2.1 Il percorso prevede 3 (tre) incontri al mese.

2.2 Ciascun incontro ha una durata media di 1 ora e 30 minuti (un'ora e trenta minuti).

2.3 La durata effettiva della singola seduta è variabile e subordinata al numero di partecipanti presenti: a titolo meramente esemplificativo, nell'ipotesi di partecipazione ridotta (ad esempio 2 partecipanti), la seduta potrà avere una durata sensibilmente inferiore alla durata media e non sarà svolta integralmente.

2.4 Il Formatore si riserva la facoltà di modulare durata, contenuti e svolgimento di ciascuna seduta in base alla partecipazione effettiva, senza che ciò configuri un inadempimento contrattuale.

# Art. 3 - Ospiti

3.1 Il Formatore potrà avvalersi, in via occasionale o continuativa, della collaborazione di ospiti esterni qualificati, anche appartenenti ad altre professionalità, per l'approfondimento di specifici temi oggetto del percorso.

# Art. 4 - Registrazioni e area riservata

4.1 Gli incontri potranno essere registrati dal Formatore.

4.2 La registrazione di ciascun incontro sarà resa disponibile al Partecipante nella propria area riservata entro 48 (quarantotto) ore dalla conclusione della seduta.

4.3 La registrazione potrà essere soggetta ad attività di editing e potrà essere tagliata o integrata in corrispondenza di parti sensibili o ritenute non idonee alla diffusione, anche a tutela della riservatezza del Formatore, degli ospiti e degli altri partecipanti.

4.4 È vietato al Partecipante effettuare registrazioni autonome delle sedute, nonché riprodurre, condividere o diffondere le registrazioni fornite, salvo diverso accordo scritto.

# Art. 5 - Corrispettivo e condizioni economiche

5.1 La partecipazione al percorso prevede il pagamento del corrispettivo indicato nel riepilogo del presente modulo, secondo l'opzione scelta dal Partecipante: a) Opzione A - Canone mensile, per un impegno minimo obbligatorio pari alla durata del percorso in mesi consecutivi; b) Opzione B - Forfait complessivo per l'intero percorso, corrisposto in un'unica soluzione.

5.2 Il pagamento è anticipato e dovrà essere effettuato secondo le modalità e le scadenze indicate nel riepilogo (in caso di Opzione A, all'inizio di ciascun mese; in caso di Opzione B, prima dell'avvio del percorso).

5.3 Il mancato o ritardato pagamento comporta la sospensione dell'accesso agli incontri e all'area riservata, fatto salvo il diritto del Formatore di agire per l'integrale adempimento.

5.4 Il corrispettivo di cui al presente articolo non configura, né può in alcun modo essere qualificato come, una operazione di credito al consumo ai sensi della normativa vigente in materia: esso rappresenta unicamente il prezzo dovuto per la prestazione di un servizio professionale di natura continuativa e non l'oggetto di alcuna concessione, finanziamento o dilazione.

5.5 Con la sottoscrizione del presente modulo, il Partecipante assume l'obbligazione irrevocabile di corrispondere l'intero corrispettivo pattuito, secondo le modalità e per la durata prescelta. L'adesione al percorso comporta, pertanto, l'assunzione di un impegno economico vincolante: non è ammesso il recesso unilaterale da parte del Partecipante, né la sospensione o l'interruzione dei pagamenti per sua volontà. L'eventuale mancato o tardivo pagamento non estingue l'obbligazione assunta, fermo restando il diritto del Formatore di agire per l'integrale adempimento, anche in via giudiziale.

# Art. 6 - Diritti di proprietà intellettuale

6.1 Tutti i materiali forniti nell'ambito del percorso (slides, registrazioni, dispense, casi studio, schemi) sono di esclusiva proprietà del Formatore e/o dei relativi titolari e sono concessi al Partecipante esclusivamente per uso personale e professionale, con espresso divieto di cessione, riproduzione e diffusione a terzi.

# Art. 7 - Trattamento dei dati personali

7.1 I dati personali del Partecipante sono trattati dal Formatore nel rispetto del Regolamento (UE) 2016/679 (GDPR) e della normativa nazionale applicabile, esclusivamente per finalità connesse all'erogazione del percorso, alla gestione dell'area riservata e agli adempimenti contabili e fiscali.

# Art. 8 - Presa visione e accettazione

8.1 Il Partecipante dichiara di aver preso visione dell'informativa e di accettare integralmente e incondizionatamente le condizioni sopra indicate.

8.2 Il presente modulo, sottoscritto per accettazione, costituisce integrale regolamentazione del rapporto tra le Parti.$testo$
)
on conflict (slug) do nothing;

-- Bootcamp e Direzione scendono di una posizione nel menu
update attivita set ordine = 3 where slug = 'bootcamp' and ordine = 2;
update attivita set ordine = 4 where slug = 'direzione' and ordine = 3;

-- I due listini della Supervisione (4 mesi):
--   Rinnovo:       55 €/mese (220 €) oppure 200 € in unica soluzione
--   Nuovo accesso: 70 €/mese (280 €) oppure 250 € in unica soluzione
insert into percorsi (attivita_id, nome, edizione, durata, modalita, prezzo_listino, attivo)
select a.id, s.nome, '', '4 mesi',
       'Online · 3 incontri al mese (circa 1h30) · registrazioni nell''area riservata entro 48 ore',
       s.prezzo, true
from attivita a
cross join (values
  ('Supervisione · Rinnovo (55 €/mese · 200 € unica)', 220.00),
  ('Supervisione · Nuovo accesso (70 €/mese · 250 € unica)', 280.00)
) as s(nome, prezzo)
where a.slug = 'supervisione'
  and not exists (select 1 from percorsi p where p.attivita_id = a.id and p.nome = s.nome);

-- Controllo: 3 percorsi LUCE (solo Marzo 2027 aperta) e 2 di Supervisione
select a.nome as attivita, p.nome as percorso, p.edizione, p.attivo as aperta, p.prezzo_listino
from percorsi p join attivita a on a.id = p.attivita_id
order by a.ordine, p.nome, p.edizione;
