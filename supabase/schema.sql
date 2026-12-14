-- =====================================================================
-- LUCE Gestionale — schema unico (RISE FOR GOOD S.L.)
-- Sostituisce: danza-flow-tracker (rate, fatture, conti) e
--              documentiluce (prese visione, firme).
-- Da eseguire UNA volta nel SQL Editor di un progetto Supabase NUOVO.
-- È rieseguibile: usa "if not exists" / "create or replace" dove possibile.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Tipi
-- ---------------------------------------------------------------------
do $$ begin
  create type ruolo as enum ('admin', 'tutor');
exception when duplicate_object then null; end $$;

do $$ begin
  create type metodo_pagamento as enum ('bonifico', 'stripe', 'paypal', 'klarna', 'contanti');
exception when duplicate_object then null; end $$;

do $$ begin
  create type stato_iscrizione as enum ('da_firmare', 'attiva', 'completata', 'ritirata');
exception when duplicate_object then null; end $$;

do $$ begin
  create type stato_documento as enum ('da_firmare', 'firmato', 'annullato');
exception when duplicate_object then null; end $$;

do $$ begin
  create type tipo_movimento as enum ('entrata', 'spesa', 'dividendo');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- Team: profili con ruolo
-- ---------------------------------------------------------------------
create table if not exists profili (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null default '',
  email text not null default '',
  ruolo ruolo not null default 'tutor',
  attivo boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profili where id = auth.uid() and ruolo = 'admin' and attivo);
$$;

create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profili where id = auth.uid() and attivo);
$$;

-- Ogni nuovo utente Auth riceve un profilo "tutor" (l'admin poi cambia il ruolo).
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profili (id, nome, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'nome', split_part(new.email, '@', 1)), new.email)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

revoke execute on function handle_new_user() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Dati della società (una sola riga, modificabile da Impostazioni)
-- ---------------------------------------------------------------------
create table if not exists societa (
  id int primary key default 1 check (id = 1),
  ragione_sociale text not null default 'RISE FOR GOOD S.L.',
  nif text not null default '',
  indirizzo text not null default 'Paseo del Revellín 25, ET Pta B',
  cap text not null default '51001',
  citta text not null default 'Ceuta',
  provincia text not null default 'Ceuta',
  paese text not null default 'España',
  email text not null default 'istitutointluce@gmail.com',
  telefono text not null default '',
  iban text not null default '',
  -- Imposta indiretta in fattura: con aliquota 0 la riga non compare e vale la nota in fattura
  -- (dicitura concordata con il gestor, es. vendite fuori Ceuta).
  imposta_nome text not null default '',
  imposta_aliquota numeric(5,2) not null default 0,
  nota_fattura text not null default '',
  serie_fattura text not null default 'F',
  -- Le rate pagate da questa data in poi vanno fatturate dalla società (prima fatturava Marta).
  fatturazione_dal date not null default '2027-01-01',
  -- Intestazione che compare nei documenti da firmare.
  intestazione_documenti text not null default 'Istituto Internazionale LUCE Danza Somatica e Terapeutica©',
  updated_at timestamptz not null default now()
);
insert into societa (id) values (1) on conflict (id) do nothing;
-- Niente IPSI: le vendite sono quasi tutte fuori Ceuta (la nota in fattura riporta la dicitura del gestor).
update societa set imposta_nome = '' where imposta_nome = 'IPSI' and imposta_aliquota = 0;

-- ---------------------------------------------------------------------
-- Percorsi / edizioni (LUCE Marzo '27, Il Corpo al Centro, Formazione continua…)
-- ---------------------------------------------------------------------
create table if not exists percorsi (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  edizione text not null default '',
  data_inizio date,
  durata text not null default '',
  modalita text not null default '',
  prezzo_listino numeric(10,2),
  attivo boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Persone: anagrafica UNICA (studentesse, partecipanti)
-- ---------------------------------------------------------------------
create table if not exists persone (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  email text,
  telefono text,
  codice_fiscale text,
  indirizzo text,
  luogo_nascita text,
  data_nascita text,
  note text,
  creato_da uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists persone_email_idx on persone (lower(email));
create index if not exists persone_nome_idx on persone (lower(nome));

-- ---------------------------------------------------------------------
-- Iscrizioni: persona × percorso, con totale e metodo
-- ---------------------------------------------------------------------
create table if not exists iscrizioni (
  id uuid primary key default gen_random_uuid(),
  persona_id uuid not null references persone(id) on delete cascade,
  percorso_id uuid references percorsi(id) on delete set null,
  tutor_id uuid references auth.users(id) on delete set null default auth.uid(),
  totale numeric(10,2) not null default 0,
  metodo metodo_pagamento not null default 'bonifico',
  stato stato_iscrizione not null default 'da_firmare',
  note text,
  created_at timestamptz not null default now()
);
create index if not exists iscrizioni_persona_idx on iscrizioni (persona_id);

-- ---------------------------------------------------------------------
-- Rate: una riga per rata (sostituisce rata2/rata3, accordi personalizzati e scadenze_rate jsonb)
-- ---------------------------------------------------------------------
create table if not exists rate (
  id uuid primary key default gen_random_uuid(),
  iscrizione_id uuid not null references iscrizioni(id) on delete cascade,
  numero int not null check (numero >= 0), -- 0 = acconto/iscrizione
  importo numeric(10,2) not null check (importo >= 0),
  scadenza date,
  pagata_il date,
  metodo metodo_pagamento,
  note text,
  created_at timestamptz not null default now(),
  unique (iscrizione_id, numero)
);
create index if not exists rate_scadenza_idx on rate (scadenza) where pagata_il is null;

-- ---------------------------------------------------------------------
-- Fatture: numerazione progressiva automatica per serie e anno
-- ---------------------------------------------------------------------
create table if not exists fatture (
  id uuid primary key default gen_random_uuid(),
  serie text not null,
  anno int not null,
  numero int not null,
  data_emissione date not null default current_date,
  persona_id uuid references persone(id) on delete set null,
  rata_id uuid unique references rate(id) on delete set null,
  cliente_nome text not null,
  cliente_nif text,
  cliente_indirizzo text,
  descrizione text not null,
  imponibile numeric(10,2) not null,
  imposta_nome text not null default '',
  imposta_aliquota numeric(5,2) not null default 0,
  imposta_importo numeric(10,2) not null default 0,
  totale numeric(10,2) not null,
  metodo metodo_pagamento,
  data_pagamento date,
  emittente jsonb not null, -- copia dei dati società al momento dell'emissione
  annullata boolean not null default false,
  created_at timestamptz not null default now(),
  unique (serie, anno, numero)
);

-- Emette una fattura con il prossimo numero libero (nessun buco, nessun doppione).
-- Importo inteso come TOTALE incassato: l'imposta viene scorporata.
-- La firma della funzione è cambiata (attività): via la versione precedente.
drop function if exists emetti_fattura(text, text, numeric, date, uuid, uuid, text, text, metodo_pagamento, date);
create or replace function emetti_fattura(
  p_cliente_nome text,
  p_descrizione text,
  p_totale numeric,
  p_data date default current_date,
  p_persona_id uuid default null,
  p_rata_id uuid default null,
  p_cliente_nif text default null,
  p_cliente_indirizzo text default null,
  p_metodo metodo_pagamento default null,
  p_data_pagamento date default null,
  p_attivita_id uuid default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  s societa;
  v_anno int := extract(year from p_data)::int;
  v_numero int;
  v_imponibile numeric(10,2);
  v_id uuid;
  v_attivita uuid := p_attivita_id;
begin
  if not is_admin() then
    raise exception 'Solo un admin può emettere fatture';
  end if;
  select * into s from societa where id = 1;
  if p_data < s.fatturazione_dal or coalesce(p_data_pagamento, p_data) < s.fatturazione_dal then
    raise exception 'La società fattura i pagamenti dal %: quelli precedenti li fatturava Marta.', to_char(s.fatturazione_dal, 'DD/MM/YYYY');
  end if;
  -- Attività della fattura: quella indicata, altrimenti quella del percorso della rata.
  if v_attivita is null and p_rata_id is not null then
    select pc.attivita_id into v_attivita
      from rate r join iscrizioni i on i.id = r.iscrizione_id join percorsi pc on pc.id = i.percorso_id
      where r.id = p_rata_id;
  end if;
  perform pg_advisory_xact_lock(hashtext('fattura:' || s.serie_fattura || ':' || v_anno));
  select coalesce(max(numero), 0) + 1 into v_numero
    from fatture where serie = s.serie_fattura and anno = v_anno;
  v_imponibile := round(p_totale / (1 + s.imposta_aliquota / 100), 2);
  insert into fatture (serie, anno, numero, data_emissione, persona_id, rata_id,
    cliente_nome, cliente_nif, cliente_indirizzo, descrizione,
    imponibile, imposta_nome, imposta_aliquota, imposta_importo, totale,
    metodo, data_pagamento, emittente, attivita_id)
  values (s.serie_fattura, v_anno, v_numero, p_data, p_persona_id, p_rata_id,
    p_cliente_nome, p_cliente_nif, p_cliente_indirizzo, p_descrizione,
    v_imponibile, s.imposta_nome, s.imposta_aliquota, p_totale - v_imponibile, p_totale,
    p_metodo, p_data_pagamento,
    jsonb_build_object('ragione_sociale', s.ragione_sociale, 'nif', s.nif,
      'indirizzo', s.indirizzo, 'cap', s.cap, 'citta', s.citta, 'provincia', s.provincia,
      'paese', s.paese, 'email', s.email, 'telefono', s.telefono, 'iban', s.iban,
      'nota_fattura', s.nota_fattura), v_attivita)
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- Movimenti della società: altre entrate, spese, dividendi
-- ---------------------------------------------------------------------
create table if not exists movimenti (
  id uuid primary key default gen_random_uuid(),
  tipo tipo_movimento not null,
  categoria text not null default 'altro',
  descrizione text not null,
  importo numeric(10,2) not null check (importo >= 0),
  data date not null default current_date,
  metodo metodo_pagamento,
  created_at timestamptz not null default now()
);
create index if not exists movimenti_data_idx on movimenti (data);

-- ---------------------------------------------------------------------
-- Documenti da firmare (presa visione, …) con link riservato
-- ---------------------------------------------------------------------
create table if not exists documenti (
  id uuid primary key default gen_random_uuid(),
  tipo text not null default 'presa_visione',
  titolo text not null,
  persona_id uuid references persone(id) on delete cascade,
  iscrizione_id uuid references iscrizioni(id) on delete cascade,
  token text not null unique default encode(gen_random_bytes(24), 'hex'),
  stato stato_documento not null default 'da_firmare',
  -- Condizioni "congelate" al momento della creazione del link: il PDF firmato le riporta identiche.
  dati jsonb not null default '{}'::jsonb,
  firmato_il timestamptz,
  firma_luogo text,
  firma_ip text,
  pdf_path text,
  creato_da uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists documenti_persona_idx on documenti (persona_id);

-- ---------------------------------------------------------------------
-- Attività della società: LUCE, Bootcamp, Direzione commerciale…
-- Ognuna ha i suoi percorsi, il suo documento da firmare e i suoi collaboratori;
-- la numerazione delle fatture resta unica per tutta la società.
-- ---------------------------------------------------------------------
create table if not exists attivita (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  nome text not null,
  ha_iscrizioni boolean not null default true,   -- false: solo fatture libere (es. direzione commerciale)
  firma_richiesta boolean not null default true, -- all'iscrizione parte il link di firma
  doc_titolo text not null default 'Presa visione e conferma iscrizione',
  doc_sottotitolo text not null default '',
  doc_testo text,                                -- condizioni; vuoto = testo standard LUCE (solo per LUCE)
  logo boolean not null default false,           -- logo LUCE su pagina di firma e PDF
  ordine int not null default 0,
  attiva boolean not null default true,
  created_at timestamptz not null default now()
);
insert into attivita (slug, nome, ha_iscrizioni, firma_richiesta, doc_sottotitolo, logo, ordine) values
  ('luce', 'LUCE', true, true, 'Marta Schiabel - Istituto Internazionale LUCE Danza Somatica e Terapeutica©', true, 1),
  ('bootcamp', 'Bootcamp Forza per il bene', true, true, '', false, 2),
  ('direzione', 'Direzione commerciale', false, false, '', false, 3)
on conflict (slug) do nothing;

alter table percorsi add column if not exists attivita_id uuid references attivita(id);
update percorsi set attivita_id = (select id from attivita where slug = 'luce') where attivita_id is null;
alter table percorsi alter column attivita_id set not null;
alter table fatture add column if not exists attivita_id uuid references attivita(id);
update fatture f set attivita_id = pc.attivita_id
  from rate r join iscrizioni i on i.id = r.iscrizione_id join percorsi pc on pc.id = i.percorso_id
  where f.rata_id = r.id and f.attivita_id is null;
alter table movimenti add column if not exists attivita_id uuid references attivita(id);
-- Spese: fornitore, numero della fattura ricevuta e file allegato (PDF o foto)
alter table movimenti add column if not exists fornitore text;
alter table movimenti add column if not exists numero_documento text;
alter table movimenti add column if not exists allegato_path text;
alter table movimenti add column if not exists allegato_nome text;

-- Su quali attività lavora ogni collaboratore (uno, entrambe, …)
create table if not exists collaboratori_attivita (
  profilo_id uuid not null references profili(id) on delete cascade,
  attivita_id uuid not null references attivita(id) on delete cascade,
  primary key (profilo_id, attivita_id)
);

-- ---------------------------------------------------------------------
-- updated_at automatico
-- ---------------------------------------------------------------------
create or replace function touch_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists persone_touch on persone;
create trigger persone_touch before update on persone for each row execute function touch_updated_at();
drop trigger if exists societa_touch on societa;
create trigger societa_touch before update on societa for each row execute function touch_updated_at();

-- =====================================================================
-- Sicurezza (RLS)
--   admin  → vede e modifica tutto
--   tutor  → solo le proprie iscritte e i propri link; niente conti né fatture
-- Le pagine pubbliche di firma usano la service role lato server, mai il browser.
-- =====================================================================
alter table profili   enable row level security;
alter table societa   enable row level security;
alter table percorsi  enable row level security;
alter table persone   enable row level security;
alter table iscrizioni enable row level security;
alter table rate      enable row level security;
alter table fatture   enable row level security;
alter table movimenti enable row level security;
alter table attivita  enable row level security;
alter table collaboratori_attivita enable row level security;
alter table documenti enable row level security;

-- Funzioni di supporto per le policy (evitano ricorsioni tra tabelle).
create or replace function tutor_di_iscrizione(p_iscrizione uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from iscrizioni where id = p_iscrizione and tutor_id = auth.uid());
$$;
create or replace function persona_visibile(p_persona uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from persone where id = p_persona and creato_da = auth.uid())
      or exists (select 1 from iscrizioni where persona_id = p_persona and tutor_id = auth.uid());
$$;
create or replace function collabora_a(p_attivita uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from collaboratori_attivita where profilo_id = auth.uid() and attivita_id = p_attivita);
$$;
create or replace function percorso_consentito(p_percorso uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from percorsi p join collaboratori_attivita c on c.attivita_id = p.attivita_id
                 where p.id = p_percorso and c.profilo_id = auth.uid());
$$;

do $$
declare r record;
begin
  -- elimina le policy esistenti così lo script resta rieseguibile
  for r in select policyname, tablename from pg_policies where schemaname = 'public'
  loop execute format('drop policy if exists %I on %I', r.policyname, r.tablename); end loop;
end $$;

-- profili
create policy profili_sel on profili for select to authenticated using (id = auth.uid() or is_admin());
create policy profili_upd on profili for update to authenticated using (is_admin()) with check (is_admin());

-- societa: tutto lo staff la legge (serve nei documenti), solo admin la modifica
create policy societa_sel on societa for select to authenticated using (is_staff());
create policy societa_upd on societa for update to authenticated using (is_admin()) with check (is_admin());

-- percorsi
create policy percorsi_sel on percorsi for select to authenticated using (is_admin() or (is_staff() and collabora_a(attivita_id)));
create policy percorsi_adm on percorsi for all to authenticated using (is_admin()) with check (is_admin());

-- persone
create policy persone_adm on persone for all to authenticated using (is_admin()) with check (is_admin());
create policy persone_tutor_sel on persone for select to authenticated
  using (is_staff() and (creato_da = auth.uid() or persona_visibile(id)));
create policy persone_tutor_ins on persone for insert to authenticated with check (is_staff() and creato_da = auth.uid());
create policy persone_tutor_upd on persone for update to authenticated
  using (is_staff() and (creato_da = auth.uid() or persona_visibile(id)))
  with check (is_staff() and (creato_da = auth.uid() or persona_visibile(id)));

-- iscrizioni
create policy iscr_adm on iscrizioni for all to authenticated using (is_admin()) with check (is_admin());
create policy iscr_tutor_sel on iscrizioni for select to authenticated using (is_staff() and tutor_id = auth.uid());
create policy iscr_tutor_ins on iscrizioni for insert to authenticated
  with check (is_staff() and tutor_id = auth.uid() and percorso_consentito(percorso_id));

-- rate: la tutor crea il piano e lo vede; segnare i pagamenti è solo admin
create policy rate_adm on rate for all to authenticated using (is_admin()) with check (is_admin());
create policy rate_tutor_sel on rate for select to authenticated using (is_staff() and tutor_di_iscrizione(iscrizione_id));
create policy rate_tutor_ins on rate for insert to authenticated
  with check (is_staff() and tutor_di_iscrizione(iscrizione_id) and pagata_il is null);

-- attività: tutti le leggono, solo admin le modifica; assegnazioni: ognuno vede le proprie
create policy attivita_sel on attivita for select to authenticated using (is_staff());
create policy attivita_adm on attivita for all to authenticated using (is_admin()) with check (is_admin());
create policy collab_sel on collaboratori_attivita for select to authenticated using (profilo_id = auth.uid() or is_admin());
create policy collab_adm on collaboratori_attivita for all to authenticated using (is_admin()) with check (is_admin());

-- fatture e movimenti: solo admin (le fatture non si cancellano: si annullano)
create policy fatture_sel on fatture for select to authenticated using (is_admin());
create policy fatture_upd on fatture for update to authenticated using (is_admin()) with check (is_admin());
create policy movimenti_adm on movimenti for all to authenticated using (is_admin()) with check (is_admin());

-- documenti
create policy doc_adm on documenti for all to authenticated using (is_admin()) with check (is_admin());
create policy doc_tutor_sel on documenti for select to authenticated using (is_staff() and creato_da = auth.uid());
create policy doc_tutor_ins on documenti for insert to authenticated with check (is_staff() and creato_da = auth.uid());
-- il collaboratore può annullare i propri link non ancora firmati
create policy doc_tutor_upd on documenti for update to authenticated
  using (is_staff() and creato_da = auth.uid() and stato = 'da_firmare')
  with check (is_staff() and creato_da = auth.uid() and stato in ('da_firmare', 'annullato'));

-- I progetti Supabase recenti non danno più accesso automatico alle tabelle:
-- i permessi vanno concessi esplicitamente. Le regole RLS sopra restano il filtro.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on function is_admin(), is_staff(), tutor_di_iscrizione(uuid), persona_visibile(uuid), collabora_a(uuid), percorso_consentito(uuid) to authenticated;
grant execute on function emetti_fattura(text, text, numeric, date, uuid, uuid, text, text, metodo_pagamento, date, uuid) to authenticated;
revoke execute on function emetti_fattura(text, text, numeric, date, uuid, uuid, text, text, metodo_pagamento, date, uuid) from anon, public;

-- ---------------------------------------------------------------------
-- Storage: bucket privato per i PDF (accesso solo dal server con link temporanei)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('documenti', 'documenti', false)
on conflict (id) do nothing;

-- =====================================================================
-- Dopo aver creato il tuo utente (Authentication → Users → Add user),
-- rendilo admin con:
--   update profili set ruolo = 'admin' where email = 'TUA-EMAIL';
-- =====================================================================
