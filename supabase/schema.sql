-- Base de l'appli TAH Beauty Room (réservations + suivi des encaissements).
-- À coller UNE FOIS dans Supabase → SQL Editor → Run. On peut le recoller sans risque
-- après une mise à jour : il ne supprime rien.
--
-- Sécurité (RGPD) :
--  • Toutes les tables sont fermées (RLS activé).
--  • Seule la pro (son compte, inscrit dans la table « pros ») peut lire et modifier les données.
--  • Les clientes (sans compte) n'utilisent que 3 fonctions : voir les prestations, voir les
--    créneaux libres, réserver. Elles ne voient jamais les autres clientes ni l'adresse.

-- ---------------------------------------------------------------
-- 1. Les tables
-- ---------------------------------------------------------------

-- Les comptes autorisés à ouvrir l'espace pro (ajoutés à la main, voir README)
create table if not exists pros (
  user_id uuid primary key
);

-- Les réglages du salon (une seule ligne)
create table if not exists reglages (
  id                    int primary key default 1 check (id = 1),
  nom_salon             text not null default 'TAH Beauty Room',
  accueil               text not null default 'Salon privé à Mérignac – Bordeaux. L''adresse exacte vous est envoyée après la réservation.',
  conseils              text not null default '',   -- un conseil par ligne, affiché sur la page de réservation
  paiement_acompte      text not null default '',   -- comment payer l'acompte (Wero, Lydia, IBAN…)
  delai_acompte_heures  int  not null default 48,   -- délai pour verser l'acompte
  regle_annulation      text not null default '',   -- ce qui se passe en cas d'annulation
  adresse               text not null default '',   -- PRIVÉE : jamais montrée sur la page publique
  infos_acces           text not null default '',   -- PRIVÉES : code, étage, parking…
  pas_minutes           int  not null default 30  check (pas_minutes between 5 and 120),   -- un créneau toutes les X min
  battement_minutes     int  not null default 15  check (battement_minutes between 0 and 120), -- pause entre deux RDV
  delai_min_heures      int  not null default 12  check (delai_min_heures between 0 and 720), -- réserver au moins X h avant
  horizon_jours         int  not null default 60  check (horizon_jours between 1 and 365)     -- réserver au plus X jours à l'avance
);
insert into reglages (id) values (1) on conflict do nothing;

-- Les prestations (pose, remplissage, rehaussement…)
create table if not exists prestations (
  id               bigint generated always as identity primary key,
  nom              text not null,
  description      text not null default '',
  prix             numeric(8,2) not null check (prix >= 0),
  duree_min        int not null check (duree_min between 5 and 600),
  acompte          boolean not null default false,
  acompte_montant  numeric(8,2) not null default 0 check (acompte_montant >= 0),
  actif            boolean not null default true,   -- false = cachée sur la page de réservation
  ordre            int not null default 0
);

-- Les horaires : une ligne par plage (ex. lundi 9h30-12h30 et lundi 14h-19h)
create table if not exists horaires (
  id     bigint generated always as identity primary key,
  jour   int  not null check (jour between 1 and 7),   -- 1 = lundi … 7 = dimanche
  debut  time not null,
  fin    time not null,
  check (fin > debut)
);

-- Les fermetures (vacances, jour off, rendez-vous perso…)
create table if not exists fermetures (
  id     bigint generated always as identity primary key,
  debut  timestamptz not null,
  fin    timestamptz not null,
  motif  text not null default '',
  check (fin > debut)
);

-- Les clientes : seulement le nécessaire (RGPD)
create table if not exists clientes (
  id       uuid primary key default gen_random_uuid(),
  prenom   text not null,
  nom      text not null default '',
  tel      text not null default '',
  email    text not null default '',
  notes    text not null default '',   -- notes de la pro (allergies, préférences…)
  cree_le  timestamptz not null default now()
);
create index if not exists clientes_tel on clientes (tel);

-- Les rendez-vous, avec le suivi des encaissements
create table if not exists rdv (
  id              uuid primary key default gen_random_uuid(),
  cliente_id      uuid references clientes(id) on delete set null,
  prestation_id   bigint references prestations(id) on delete set null,
  prestation_nom  text not null,                         -- copié : reste juste même si la prestation change
  debut           timestamptz not null,
  fin             timestamptz not null,
  prix            numeric(8,2) not null default 0 check (prix >= 0),
  acompte         numeric(8,2) not null default 0 check (acompte >= 0),  -- 0 = pas d'acompte
  acompte_recu    boolean not null default false,
  acompte_recu_le date,
  acompte_mode    text not null default '',
  solde_recu      boolean not null default false,        -- le reste à payer est réglé
  solde_recu_le   date,
  solde_mode      text not null default '',
  statut          text not null default 'a_venir' check (statut in ('a_venir', 'fait', 'annule')),
  note            text not null default '',              -- courbure, longueur, colle, remarques…
  source          text not null default 'pro' check (source in ('pro', 'en_ligne')),
  cree_le         timestamptz not null default now(),
  check (fin > debut),
  check (acompte <= prix)
);
create index if not exists rdv_debut on rdv (debut);
create index if not exists rdv_cliente on rdv (cliente_id);

-- ---------------------------------------------------------------
-- 2. Qui a le droit de faire quoi
-- ---------------------------------------------------------------

-- Vrai seulement pour un compte inscrit dans « pros »
create or replace function est_pro() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from pros where user_id = auth.uid());
$$;

alter table pros        enable row level security;
alter table reglages    enable row level security;
alter table prestations enable row level security;
alter table horaires    enable row level security;
alter table fermetures  enable row level security;
alter table clientes    enable row level security;
alter table rdv         enable row level security;

-- Personne n'accède aux tables sans compte ; la table « pros » ne se modifie que dans Supabase
revoke all on pros, reglages, prestations, horaires, fermetures, clientes, rdv from anon, authenticated;
grant select, insert, update, delete on prestations, horaires, fermetures, clientes, rdv to authenticated;
grant select, update on reglages to authenticated;

do $$
declare t text;
begin
  foreach t in array array['reglages', 'prestations', 'horaires', 'fermetures', 'clientes', 'rdv'] loop
    execute format('drop policy if exists pro_seulement on %I', t);
    execute format('create policy pro_seulement on %I for all to authenticated using (est_pro()) with check (est_pro())', t);
  end loop;
end $$;

-- ---------------------------------------------------------------
-- 3. Les fonctions de la page de réservation (sans compte)
-- ---------------------------------------------------------------

-- Ce que la page publique affiche : le salon, les conseils et les prestations actives (sans l'adresse)
create or replace function catalogue() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'salon',      r.nom_salon,
    'accueil',    r.accueil,
    'conseils',   r.conseils,
    'annulation', r.regle_annulation,
    'prestations', coalesce((
      select json_agg(json_build_object(
        'id', p.id, 'nom', p.nom, 'description', p.description, 'prix', p.prix, 'duree_min', p.duree_min,
        'acompte', case when p.acompte then least(p.acompte_montant, p.prix) else 0 end
      ) order by p.ordre, p.id)
      from prestations p where p.actif), '[]'::json)
  )
  from reglages r where r.id = 1;
$$;

-- Les créneaux libres pour une prestation, entre deux dates (au plus 31 jours d'un coup).
-- Un créneau est libre s'il tient dans les horaires, hors fermetures, sans chevaucher
-- un autre rendez-vous (pause comprise), assez tard (délai mini) et pas trop loin (horizon).
create or replace function creneaux(p_prestation bigint, p_du date, p_au date)
returns table (creneau timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  r reglages;
  d prestations;
  aujourdhui date := (now() at time zone 'Europe/Paris')::date;
begin
  select * into r from reglages where id = 1;
  select * into d from prestations where id = p_prestation and actif;
  if d.id is null or p_du is null or p_au is null then return; end if;
  p_du := greatest(p_du, aujourdhui);
  p_au := least(p_au, p_du + 31, aujourdhui + r.horizon_jours);
  return query
    with jours as (
      select g::date as j from generate_series(p_du::timestamp, p_au::timestamp, interval '1 day') g
    ), plages as (
      select (j.j + h.debut) at time zone 'Europe/Paris' as pd,
             (j.j + h.fin)   at time zone 'Europe/Paris' as pf
      from jours j join horaires h on h.jour = extract(isodow from j.j)
    ), candidats as (
      select s from plages p,
        generate_series(p.pd, p.pf - make_interval(mins => d.duree_min), make_interval(mins => r.pas_minutes)) s
    )
    select distinct c.s from candidats c
    where c.s >= now() + make_interval(hours => r.delai_min_heures)
      and not exists (select 1 from fermetures f
                      where tstzrange(f.debut, f.fin) && tstzrange(c.s, c.s + make_interval(mins => d.duree_min)))
      and not exists (select 1 from rdv x
                      where x.statut <> 'annule'
                        and tstzrange(x.debut - make_interval(mins => r.battement_minutes),
                                      x.fin + make_interval(mins => r.battement_minutes))
                            && tstzrange(c.s, c.s + make_interval(mins => d.duree_min)))
    order by 1;
end $$;

-- Réserver : vérifie que le créneau est encore libre, retrouve ou crée la cliente, crée le RDV.
-- Renvoie le récapitulatif et comment payer l'acompte (mais pas l'adresse : la pro l'envoie elle-même).
create or replace function reserver(p_prestation bigint, p_debut timestamptz,
                                    p_prenom text, p_nom text, p_tel text, p_email text)
returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  r reglages;
  d prestations;
  v_tel text := regexp_replace(coalesce(p_tel, ''), '[^0-9+]', '', 'g');
  v_jour date := (p_debut at time zone 'Europe/Paris')::date;
  c_id uuid;
  v_acompte numeric;
  nouveau rdv;
begin
  p_prenom := left(btrim(coalesce(p_prenom, '')), 60);
  p_nom    := left(btrim(coalesce(p_nom, '')), 60);
  p_email  := left(lower(btrim(coalesce(p_email, ''))), 120);
  if p_prenom = '' or p_nom = '' then raise exception 'Merci d''indiquer votre prénom et votre nom.'; end if;
  if length(v_tel) < 10 or length(v_tel) > 16 then raise exception 'Numéro de téléphone invalide.'; end if;
  if p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Adresse e-mail invalide.'; end if;

  select * into d from prestations where id = p_prestation and actif;
  if d.id is null then raise exception 'Cette prestation n''est plus proposée.'; end if;

  -- Une réservation à la fois : deux clientes ne peuvent pas prendre le même créneau
  perform pg_advisory_xact_lock(20261214);
  if not exists (select 1 from creneaux(p_prestation, v_jour, v_jour) c where c.creneau = p_debut) then
    raise exception 'Ce créneau vient d''être pris : choisissez-en un autre.';
  end if;

  -- Même téléphone et même prénom = même cliente ; sinon nouvelle fiche
  select id into c_id from clientes
   where tel = v_tel and lower(prenom) = lower(p_prenom)
   order by cree_le limit 1;
  if c_id is null then
    insert into clientes (prenom, nom, tel, email) values (p_prenom, p_nom, v_tel, p_email) returning id into c_id;
  else
    update clientes set email = p_email where id = c_id and email = '';
  end if;

  -- Anti-abus : pas plus de 3 rendez-vous à venir par cliente
  if (select count(*) from rdv where cliente_id = c_id and statut = 'a_venir' and debut > now()) >= 3 then
    raise exception 'Vous avez déjà 3 rendez-vous à venir : contactez-moi directement.';
  end if;

  v_acompte := case when d.acompte then least(d.acompte_montant, d.prix) else 0 end;
  insert into rdv (cliente_id, prestation_id, prestation_nom, debut, fin, prix, acompte, source)
  values (c_id, d.id, d.nom, p_debut, p_debut + make_interval(mins => d.duree_min), d.prix, v_acompte, 'en_ligne')
  returning * into nouveau;

  select * into r from reglages where id = 1;
  return json_build_object(
    'prestation', nouveau.prestation_nom,
    'debut',      nouveau.debut,
    'prix',       nouveau.prix,
    'acompte',    nouveau.acompte,
    'paiement',   case when nouveau.acompte > 0 then r.paiement_acompte else '' end,
    'delai_acompte_heures', r.delai_acompte_heures,
    'annulation', r.regle_annulation
  );
end $$;

-- Les fonctions ne sont utilisables que par ceux qui en ont besoin
revoke execute on function est_pro(), catalogue(), creneaux(bigint, date, date),
  reserver(bigint, timestamptz, text, text, text, text) from public;
grant execute on function est_pro() to authenticated;
grant execute on function catalogue(), creneaux(bigint, date, date),
  reserver(bigint, timestamptz, text, text, text, text) to anon, authenticated;
