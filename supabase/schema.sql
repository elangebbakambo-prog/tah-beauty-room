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
  statut          text not null default 'a_venir' check (statut in ('demande', 'a_venir', 'fait', 'annule')),
  note            text not null default '',              -- courbure, longueur, colle, remarques…
  source          text not null default 'pro' check (source in ('pro', 'en_ligne')),
  cree_le         timestamptz not null default now(),
  check (fin > debut),
  check (acompte <= prix)
);
create index if not exists rdv_debut on rdv (debut);
create index if not exists rdv_cliente on rdv (cliente_id);

-- ---------------------------------------------------------------
-- 1 bis. Ajouts du cahier des charges V1 (fiche cliente, fidélité, demandes, e-mails)
-- ---------------------------------------------------------------

-- Une réservation en ligne arrive comme « demande » : la pro l'accepte (→ à venir) ou la refuse (→ annulé)
alter table rdv drop constraint if exists rdv_statut_check;
alter table rdv add constraint rdv_statut_check check (statut in ('demande', 'a_venir', 'fait', 'annule'));

-- Fiche cliente complète
alter table clientes add column if not exists anniversaire date;
alter table clientes add column if not exists instagram text not null default '';
alter table clientes add column if not exists boisson text not null default '';
alter table clientes add column if not exists aime text not null default '';
alter table clientes add column if not exists allergies text not null default '';
alter table clientes add column if not exists allergies_accord boolean not null default false;  -- la cliente a accepté qu'on les note
alter table clientes add column if not exists photo text not null default '';      -- petite photo (JPEG compressé), jamais publique
alter table clientes add column if not exists parrain_id uuid references clientes(id) on delete set null;

-- Le schéma de la pose (mapping de l'œil) : [{"l": 9, "c": "C"}, …] du coin interne au coin externe
alter table rdv add column if not exists mapping jsonb;
alter table rdv add column if not exists diametre text not null default '';

-- Réglages : prénom de la pro (accueil) et e-mail où recevoir les nouvelles demandes
alter table reglages add column if not exists prenom_pro text not null default '';
alter table reglages add column if not exists email_pro text not null default '';

-- Les niveaux de fidélité, réglés par la pro (ex. 3 poses = Niveau 2, -10 %)
create table if not exists fidelite (
  id         bigint generated always as identity primary key,
  poses_min  int  not null check (poses_min >= 0),
  nom        text not null,
  avantage   text not null default ''
);

-- Envoi des e-mails (Brevo, gratuit jusqu'à 300 par jour). Rempli UNE fois dans le SQL Editor, jamais lisible depuis l'appli.
create table if not exists envoi_cfg (
  id               int primary key default 1 check (id = 1),
  brevo_cle        text not null default '',
  expediteur_email text not null default '',
  expediteur_nom   text not null default 'TAH Beauty Room'
);

-- Les codes de confirmation envoyés aux clientes (gardés 1 jour au plus)
create table if not exists codes_email (
  id        bigint generated always as identity primary key,
  email     text not null,
  code_hash text not null,
  expire    timestamptz not null,
  essais    int not null default 0,
  cree_le   timestamptz not null default now()
);
create index if not exists codes_email_email on codes_email (email, cree_le);

-- Points 6 à 9 : créneaux ouverts en plus, photos et avis de la vitrine, mentions légales, rappels
create table if not exists ouvertures (
  id     bigint generated always as identity primary key,
  debut  timestamptz not null,
  fin    timestamptz not null,
  check (fin > debut)
);
alter table prestations add column if not exists photo text not null default '';   -- photo compressée, montrée sur la vitrine
create table if not exists avis (
  id       bigint generated always as identity primary key,
  prenom   text not null,                       -- prénom (ou prénom + initiale) de la cliente
  note     int  not null check (note between 1 and 5),
  texte    text not null default '',
  le       date not null default current_date,
  visible  boolean not null default true
);
alter table reglages add column if not exists mentions text not null default '';     -- mentions légales (nom, SIRET, contact)
alter table rdv add column if not exists rappel_envoye boolean not null default false;

-- Vrai si les e-mails sont configurés (clé Brevo + expéditeur) et que Supabase sait envoyer (pg_net)
create or replace function envoi_actif() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from envoi_cfg where id = 1 and brevo_cle <> '' and expediteur_email <> '')
     and to_regproc('net.http_post') is not null;
$$;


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
alter table fidelite    enable row level security;
alter table envoi_cfg   enable row level security;
alter table codes_email enable row level security;
alter table ouvertures  enable row level security;
alter table avis        enable row level security;

-- Personne n'accède aux tables sans compte ; la table « pros » ne se modifie que dans Supabase
revoke all on pros, reglages, prestations, horaires, fermetures, clientes, rdv, fidelite, envoi_cfg, codes_email, ouvertures, avis from anon, authenticated;
grant select, insert, update, delete on prestations, horaires, fermetures, clientes, rdv, fidelite, ouvertures, avis to authenticated;
grant select, update on reglages to authenticated;

do $$
declare t text;
begin
  foreach t in array array['reglages', 'prestations', 'horaires', 'fermetures', 'clientes', 'rdv', 'fidelite', 'ouvertures', 'avis'] loop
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
    'prenom_pro', r.prenom_pro,
    'mentions',   r.mentions,
    'code_email', envoi_actif(),
    'avis', coalesce((select json_agg(json_build_object('prenom', a.prenom, 'note', a.note, 'texte', a.texte, 'le', a.le) order by a.le desc, a.id desc)
                      from (select * from avis where visible order by le desc, id desc limit 20) a), '[]'::json),
    'prestations', coalesce((
      select json_agg(json_build_object(
        'id', p.id, 'nom', p.nom, 'description', p.description, 'prix', p.prix, 'duree_min', p.duree_min, 'photo', p.photo,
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
      union all   -- les créneaux ouverts en plus depuis l'agenda
      select o.debut, o.fin from ouvertures o
      where (o.debut at time zone 'Europe/Paris')::date between p_du and p_au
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

-- ---------------------------------------------------------------
-- 4. Les e-mails (code de confirmation, demande reçue, RDV confirmé ou refusé)
-- ---------------------------------------------------------------

-- Envoie un e-mail par Brevo (en arrière-plan). Ne fait rien si les e-mails ne sont pas configurés.
create or replace function envoyer_email(p_a text, p_sujet text, p_texte text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare c envoi_cfg;
begin
  if not envoi_actif() or coalesce(p_a, '') = '' then return; end if;
  select * into c from envoi_cfg where id = 1;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using 'https://api.brevo.com/v3/smtp/email',
      jsonb_build_object('sender', jsonb_build_object('name', c.expediteur_nom, 'email', c.expediteur_email),
                         'to', jsonb_build_array(jsonb_build_object('email', p_a)),
                         'subject', p_sujet, 'textContent', p_texte),
      jsonb_build_object('api-key', c.brevo_cle, 'Content-Type', 'application/json', 'accept', 'application/json');
end $$;

-- Étape 1 de la réservation : envoyer un code à 6 chiffres à l'adresse de la cliente
create or replace function demander_code(p_email text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  v_email text := left(lower(btrim(coalesce(p_email, ''))), 120);
  v_code text := lpad((floor(random() * 1000000))::int::text, 6, '0');
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Adresse e-mail invalide.'; end if;
  if not envoi_actif() then return json_build_object('envoye', false); end if;
  delete from codes_email where cree_le < now() - interval '1 day';
  if (select count(*) from codes_email where email = v_email and cree_le > now() - interval '1 hour') >= 3
     or (select count(*) from codes_email where cree_le > now() - interval '1 hour') >= 40 then
    raise exception 'Trop de codes demandés : réessayez dans une heure.';
  end if;
  insert into codes_email (email, code_hash, expire) values (v_email, md5(v_email || ':' || v_code), now() + interval '15 minutes');
  perform envoyer_email(v_email, 'Votre code de réservation : ' || v_code,
    'Bonjour,' || chr(10) || chr(10) || 'Voici votre code pour confirmer votre demande de rendez-vous : ' || v_code ||
    chr(10) || 'Il est valable 15 minutes.' || chr(10) || chr(10) || (select nom_salon from reglages where id = 1));
  return json_build_object('envoye', true);
end $$;

-- Étape 2 : réserver. Vérifie le code (si les e-mails sont actifs) et que le créneau est encore libre,
-- retrouve ou crée la cliente, crée une DEMANDE de RDV que la pro validera.
-- Renvoie le récapitulatif et comment payer l'acompte (mais pas l'adresse : elle est envoyée à la validation).
drop function if exists reserver(bigint, timestamptz, text, text, text, text);
create or replace function reserver(p_prestation bigint, p_debut timestamptz,
                                    p_prenom text, p_nom text, p_tel text, p_email text, p_code text default null)
returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  r reglages;
  d prestations;
  k codes_email;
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

  -- Le code reçu par e-mail (une erreur est renvoyée sans « exception » pour que le nombre d'essais soit gardé)
  if envoi_actif() then
    select * into k from codes_email where email = p_email and expire > now() and essais < 5 order by cree_le desc limit 1;
    if k.id is null then
      return json_build_object('erreur', 'Code expiré : demandez-en un nouveau.');
    end if;
    if k.code_hash <> md5(p_email || ':' || btrim(coalesce(p_code, ''))) then
      update codes_email set essais = essais + 1 where id = k.id;
      return json_build_object('erreur', 'Code incorrect. Vérifiez l''e-mail reçu.');
    end if;
    delete from codes_email where email = p_email;
  end if;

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
  if (select count(*) from rdv where cliente_id = c_id and statut in ('demande', 'a_venir') and debut > now()) >= 3 then
    raise exception 'Vous avez déjà 3 rendez-vous à venir : contactez-moi directement.';
  end if;

  v_acompte := case when d.acompte then least(d.acompte_montant, d.prix) else 0 end;
  insert into rdv (cliente_id, prestation_id, prestation_nom, debut, fin, prix, acompte, source, statut)
  values (c_id, d.id, d.nom, p_debut, p_debut + make_interval(mins => d.duree_min), d.prix, v_acompte, 'en_ligne', 'demande')
  returning * into nouveau;

  select * into r from reglages where id = 1;
  perform envoyer_email(r.email_pro, 'Nouvelle demande : ' || p_prenom || ' ' || p_nom,
    p_prenom || ' ' || p_nom || ' demande « ' || d.nom || ' » le ' ||
    to_char(p_debut at time zone 'Europe/Paris', 'DD/MM à HH24"h"MI') || '.' || chr(10) ||
    'Ouvre ton espace pro pour l''accepter ou la refuser.');
  return json_build_object(
    'prestation', nouveau.prestation_nom,
    'debut',      nouveau.debut,
    'prix',       nouveau.prix,
    'acompte',    nouveau.acompte,
    'paiement',   case when nouveau.acompte > 0 then r.paiement_acompte else '' end,
    'delai_acompte_heures', r.delai_acompte_heures,
    'annulation', r.regle_annulation,
    'prenom_pro', r.prenom_pro
  );
end $$;

-- Quand la pro accepte ou refuse une demande, la cliente reçoit un e-mail (avec l'adresse si c'est accepté)
create or replace function rdv_email_statut() returns trigger
language plpgsql security definer set search_path = public as $$
declare r reglages; c clientes; quand text;
begin
  if old.statut <> 'demande' or new.statut = 'demande' then return new; end if;
  select * into r from reglages where id = 1;
  select * into c from clientes where id = new.cliente_id;
  if c.id is null or c.email = '' then return new; end if;
  quand := to_char(new.debut at time zone 'Europe/Paris', 'DD/MM à HH24"h"MI');
  if new.statut = 'a_venir' then
    perform envoyer_email(c.email, 'Rendez-vous confirmé le ' || quand,
      'Bonjour ' || c.prenom || ' !' || chr(10) || chr(10) ||
      'Votre rendez-vous « ' || new.prestation_nom || ' » est confirmé le ' || quand || '.' || chr(10) ||
      case when new.acompte > 0 and not new.acompte_recu
        then chr(10) || 'Acompte à verser : ' || new.acompte || ' €. ' || r.paiement_acompte || chr(10) else '' end ||
      case when r.adresse <> '' then chr(10) || 'Adresse : ' || r.adresse || chr(10) || r.infos_acces || chr(10) else '' end ||
      chr(10) || 'Pensez à venir sans maquillage sur les yeux. À très vite !' || chr(10) || r.nom_salon);
  elsif new.statut = 'annule' then
    perform envoyer_email(c.email, 'Votre demande de rendez-vous',
      'Bonjour ' || c.prenom || ',' || chr(10) || chr(10) ||
      'Désolée, le créneau du ' || quand || ' n''est finalement pas disponible.' || chr(10) ||
      'N''hésitez pas à en choisir un autre sur la page de réservation.' || chr(10) || chr(10) || r.nom_salon);
  end if;
  return new;
end $$;
drop trigger if exists rdv_email_statut on rdv;
create trigger rdv_email_statut after update of statut on rdv for each row execute function rdv_email_statut();

-- Rappel la veille : chaque heure, un e-mail aux clientes dont le RDV confirmé commence dans 20 à 28 h
create or replace function envoyer_rappels() returns int
language plpgsql volatile security definer set search_path = public as $$
declare r reglages; x record; n int := 0;
begin
  if not envoi_actif() then return 0; end if;
  select * into r from reglages where id = 1;
  for x in select v.*, c.prenom, c.email from rdv v join clientes c on c.id = v.cliente_id
           where v.statut = 'a_venir' and not v.rappel_envoye and c.email <> ''
             and v.debut between now() + interval '20 hours' and now() + interval '28 hours' loop
    perform envoyer_email(x.email, 'Rappel : votre rendez-vous demain à ' || to_char(x.debut at time zone 'Europe/Paris', 'HH24"h"MI'),
      'Bonjour ' || x.prenom || ' !' || chr(10) || chr(10) ||
      'Petit rappel : je vous attends demain à ' || to_char(x.debut at time zone 'Europe/Paris', 'HH24"h"MI') ||
      ' pour votre ' || lower(x.prestation_nom) || '.' || chr(10) ||
      case when r.adresse <> '' then chr(10) || 'Adresse : ' || r.adresse || chr(10) || r.infos_acces || chr(10) else '' end ||
      chr(10) || 'Pensez à venir sans maquillage sur les yeux. En cas d''empêchement, prévenez-moi au plus vite.' || chr(10) || chr(10) || r.nom_salon);
    update rdv set rappel_envoye = true where id = x.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Si pg_cron est activé (Database → Extensions), les rappels partent tout seuls chaque heure
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('tah-rappels') where exists (select 1 from cron.job where jobname = 'tah-rappels');
    perform cron.schedule('tah-rappels', '5 * * * *', 'select public.envoyer_rappels()');
  end if;
end $$;

-- 5. Restaurer une sauvegarde (bouton dans Réglages, réservé à la pro)
-- Remet ce qui manque (clientes, RDV, prestations… supprimés par erreur) sans rien effacer
-- ni écraser ce qui existe déjà. Les réglages actuels ne sont pas touchés.
create or replace function restaurer(p_donnees jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  t text; n int; bilan jsonb := '{}'::jsonb;
begin
  if not est_pro() then raise exception 'Réservé à la pro' using errcode = '42501'; end if;
  if jsonb_typeof(p_donnees) is distinct from 'object' then raise exception 'Fichier de sauvegarde illisible'; end if;
  foreach t in array array['prestations', 'horaires', 'fermetures', 'ouvertures', 'fidelite', 'avis', 'clientes', 'rdv'] loop
    if jsonb_typeof(p_donnees -> t) = 'array' then
      execute format('insert into %I overriding system value select * from jsonb_populate_recordset(null::%I, $1) on conflict (id) do nothing', t, t)
        using p_donnees -> t;
      get diagnostics n = row_count;
      bilan := bilan || jsonb_build_object(t, n);
      if t not in ('clientes', 'rdv') then
        execute format('select setval(pg_get_serial_sequence(%L, ''id''), greatest((select max(id) from %I), 1))', t, t);
      end if;
    end if;
  end loop;
  -- Recoller les liens coupés quand une cliente ou une prestation avait été supprimée
  if jsonb_typeof(p_donnees -> 'rdv') = 'array' then
    update rdv r set cliente_id = x.cliente_id from jsonb_populate_recordset(null::rdv, p_donnees -> 'rdv') x
      where r.id = x.id and r.cliente_id is null and x.cliente_id in (select id from clientes);
    update rdv r set prestation_id = x.prestation_id from jsonb_populate_recordset(null::rdv, p_donnees -> 'rdv') x
      where r.id = x.id and r.prestation_id is null and x.prestation_id in (select id from prestations);
  end if;
  if jsonb_typeof(p_donnees -> 'clientes') = 'array' then
    update clientes c set parrain_id = x.parrain_id from jsonb_populate_recordset(null::clientes, p_donnees -> 'clientes') x
      where c.id = x.id and c.parrain_id is null and x.parrain_id in (select id from clientes);
  end if;
  return bilan;
end $$;

-- Les fonctions ne sont utilisables que par ceux qui en ont besoin
revoke execute on function est_pro(), catalogue(), creneaux(bigint, date, date), envoi_actif(), envoyer_email(text, text, text),
  demander_code(text), reserver(bigint, timestamptz, text, text, text, text, text), rdv_email_statut(), envoyer_rappels(), restaurer(jsonb) from public;
grant execute on function restaurer(jsonb) to authenticated;
grant execute on function est_pro() to authenticated;
grant execute on function catalogue(), creneaux(bigint, date, date), demander_code(text),
  reserver(bigint, timestamptz, text, text, text, text, text) to anon, authenticated;
