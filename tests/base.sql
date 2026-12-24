-- Vérifications de la base : chacun ne peut faire que ce qu'il a le droit de faire.
-- Lancé par les tests automatiques sur une base vide (schema.sql + exemple.sql).
\set ON_ERROR_STOP 1
set client_min_messages = warning;

-- Une pro (inscrite) et un compte quelconque (pas inscrit)
insert into pros values ('11111111-1111-1111-1111-111111111111');
update reglages set adresse = '12 rue Secrète', infos_acces = 'Code 1234', delai_min_heures = 0 where id = 1;

-- Le prochain mardi (jour ouvert dans exemple.sql), à 9h30 heure de Paris
create temp table t (mardi date, p bigint, p2 bigint);
insert into t select (now() at time zone 'Europe/Paris')::date + (((2 - extract(isodow from now() at time zone 'Europe/Paris')::int + 7) % 7) + 7),
                     (select id from prestations where nom = 'Rehaussement de cils'),
                     (select id from prestations where nom = 'Pose cil à cil');
grant select on t to anon, authenticated;

-- ---------- Sans compte (page de réservation) ----------
set role anon;

do $$ begin
  perform * from rdv;
  raise exception 'ÉCHEC : sans compte, on ne doit pas lire les rendez-vous';
exception when insufficient_privilege then null; end $$;

do $$ begin
  perform * from clientes;
  raise exception 'ÉCHEC : sans compte, on ne doit pas lire les clientes';
exception when insufficient_privilege then null; end $$;

do $$ begin
  update reglages set adresse = 'x';
  raise exception 'ÉCHEC : sans compte, on ne doit pas modifier les réglages';
exception when insufficient_privilege then null; end $$;

do $$ begin
  if catalogue()::text like '%Secrète%' or catalogue()::text like '%1234%' then
    raise exception 'ÉCHEC : l''adresse ne doit pas apparaître sur la page publique';
  end if;
  if json_array_length(catalogue()->'prestations') <> 5 then raise exception 'ÉCHEC : 5 prestations attendues'; end if;
end $$;

do $$
declare m date := (select mardi from t); n int;
begin
  select count(*) into n from creneaux((select p from t), m, m);
  -- Mardi 9h30-19h30, 1 h de prestation, un créneau toutes les 30 min : 9h30 … 18h30 = 19 créneaux
  if n <> 19 then raise exception 'ÉCHEC : 19 créneaux attendus le mardi, trouvé %', n; end if;
  select count(*) into n from creneaux((select p from t), m - 2, m - 2);   -- dimanche : fermé
  if n <> 0 then raise exception 'ÉCHEC : le dimanche doit être fermé'; end if;
end $$;

-- Réserver 9h30
do $$
declare m date := (select mardi from t); j json;
begin
  j := reserver((select p from t), (m + time '09:30') at time zone 'Europe/Paris', 'Camille', 'Durand', '06 12 34 56 78', 'camille@exemple.fr');
  if (j->>'acompte')::numeric <> 10 then raise exception 'ÉCHEC : acompte de 10 € attendu, reçu %', j->>'acompte'; end if;
  if j::text like '%Secrète%' then raise exception 'ÉCHEC : la réservation ne doit pas donner l''adresse'; end if;
end $$;

-- Le même créneau ne peut pas être pris deux fois
do $$
declare m date := (select mardi from t);
begin
  perform reserver((select p from t), (m + time '09:30') at time zone 'Europe/Paris', 'Léa', 'Martin', '0700000000', 'lea@exemple.fr');
  raise exception 'ÉCHEC : un créneau déjà pris a été réservé';
exception when raise_exception then
  if sqlerrm like 'ÉCHEC%' then raise; end if;
end $$;

-- Après la réservation (9h30-10h30 + 15 min de pause), 10h et 10h30 ne sont plus libres, 11h l'est
do $$
declare m date := (select mardi from t);
begin
  if exists (select 1 from creneaux((select p from t), m, m) where creneau in ((m + time '10:00') at time zone 'Europe/Paris', (m + time '10:30') at time zone 'Europe/Paris')) then
    raise exception 'ÉCHEC : un créneau qui chevauche un RDV est proposé';
  end if;
  if not exists (select 1 from creneaux((select p from t), m, m) where creneau = (m + time '11:00') at time zone 'Europe/Paris') then
    raise exception 'ÉCHEC : 11h devrait être libre';
  end if;
end $$;

-- Un créneau en dehors des horaires est refusé
do $$
declare m date := (select mardi from t);
begin
  perform reserver((select p from t), (m + time '22:00') at time zone 'Europe/Paris', 'Léa', 'Martin', '0700000000', 'lea@exemple.fr');
  raise exception 'ÉCHEC : un RDV hors horaires a été accepté';
exception when raise_exception then
  if sqlerrm like 'ÉCHEC%' then raise; end if;
end $$;

-- Des coordonnées incomplètes sont refusées
do $$
declare m date := (select mardi from t);
begin
  perform reserver((select p from t), (m + time '14:00') at time zone 'Europe/Paris', '', 'Martin', '12', 'pas-un-mail');
  raise exception 'ÉCHEC : des coordonnées invalides ont été acceptées';
exception when raise_exception then
  if sqlerrm like 'ÉCHEC%' then raise; end if;
end $$;

reset role;

-- ---------- Un compte qui n'est PAS la pro ----------
set role authenticated;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';

do $$ begin
  if exists (select 1 from rdv) or exists (select 1 from clientes) then
    raise exception 'ÉCHEC : un compte inconnu voit des rendez-vous ou des clientes';
  end if;
  if exists (select 1 from reglages) then raise exception 'ÉCHEC : un compte inconnu voit les réglages (adresse)'; end if;
end $$;

do $$ begin
  insert into clientes (prenom) values ('Pirate');
  raise exception 'ÉCHEC : un compte inconnu peut ajouter une cliente';
exception when insufficient_privilege then null; end $$;

do $$ begin
  insert into pros values ('22222222-2222-2222-2222-222222222222');
  raise exception 'ÉCHEC : un compte peut se déclarer pro tout seul';
exception when insufficient_privilege then null; end $$;

-- ---------- La pro ----------
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

do $$
declare c record;
begin
  select * into c from clientes where prenom = 'Camille';
  if c is null or c.tel <> '0612345678' then raise exception 'ÉCHEC : la pro doit voir la cliente, téléphone nettoyé'; end if;
  if (select count(*) from rdv where cliente_id = c.id and source = 'en_ligne' and acompte = 10) <> 1 then
    raise exception 'ÉCHEC : la pro doit voir le RDV réservé en ligne';
  end if;
  if (select adresse from reglages) <> '12 rue Secrète' then raise exception 'ÉCHEC : la pro doit voir ses réglages'; end if;
  update rdv set acompte_recu = true, acompte_recu_le = current_date where cliente_id = c.id;
  insert into fermetures (debut, fin, motif)
    select (mardi + time '00:00') at time zone 'Europe/Paris', (mardi + 1 + time '00:00') at time zone 'Europe/Paris', 'Test' from t;
end $$;

reset role;

-- Un jour de fermeture n'a plus aucun créneau
set role anon;
do $$
declare m date := (select mardi from t);
begin
  if exists (select 1 from creneaux((select p2 from t), m, m)) then raise exception 'ÉCHEC : un jour fermé propose des créneaux'; end if;
end $$;
reset role;

\echo 'Base : toutes les vérifications sont passées ✅'

-- ---------- Ajouts V1 : demandes, fidélité, e-mails ----------
do $$ begin
  if (select statut from rdv where source = 'en_ligne' limit 1) <> 'demande' then
    raise exception 'ÉCHEC : une réservation en ligne doit arriver comme « demande »';
  end if;
end $$;

set role anon;
do $$ begin
  perform * from fidelite;
  raise exception 'ÉCHEC : sans compte, on ne doit pas lire la fidélité';
exception when insufficient_privilege then null; end $$;
do $$ begin
  perform * from envoi_cfg;
  raise exception 'ÉCHEC : la clé d''envoi des e-mails ne doit jamais être lisible';
exception when insufficient_privilege then null; end $$;
do $$ begin
  perform * from codes_email;
  raise exception 'ÉCHEC : les codes ne doivent pas être lisibles';
exception when insufficient_privilege then null; end $$;
do $$ begin
  perform envoyer_email('x@exemple.fr', 'spam', 'spam');
  raise exception 'ÉCHEC : sans compte, on ne doit pas pouvoir envoyer d''e-mail';
exception when insufficient_privilege then null; end $$;
do $$ begin
  if (demander_code('julie@exemple.fr')->>'envoye')::boolean then raise exception 'ÉCHEC : pas de code sans configuration'; end if;
  if (catalogue()->>'code_email')::boolean then raise exception 'ÉCHEC : code_email doit être faux sans configuration'; end if;
end $$;
reset role;

-- On imite l'envoi d'e-mails de Supabase (pg_net) pour vérifier le code
create schema if not exists net;
create table if not exists net.envoyes (url text, body jsonb, headers jsonb);
create or replace function net.http_post(url text, body jsonb, headers jsonb) returns bigint language sql as $$
  insert into net.envoyes values (url, body, headers); select 1::bigint $$;
insert into envoi_cfg (id, brevo_cle, expediteur_email) values (1, 'cle-de-test', 'salon@exemple.fr');
update reglages set email_pro = 'pro@exemple.fr' where id = 1;

set role anon;
do $$
declare m date := (select mardi from t) + 7; j json;
begin
  if not (catalogue()->>'code_email')::boolean then raise exception 'ÉCHEC : code_email doit être vrai une fois configuré'; end if;
  if catalogue()::text like '%cle-de-test%' then raise exception 'ÉCHEC : la clé Brevo apparaît sur la page publique'; end if;
  if not (demander_code('Julie@Exemple.fr')->>'envoye')::boolean then raise exception 'ÉCHEC : le code doit être envoyé'; end if;
  j := reserver((select p from t), (m + time '09:30') at time zone 'Europe/Paris', 'Julie', 'Moreau', '0611223344', 'julie@exemple.fr', '000000');
  if j->>'erreur' is null then raise exception 'ÉCHEC : un mauvais code a été accepté'; end if;
  j := reserver((select p from t), (m + time '09:30') at time zone 'Europe/Paris', 'Julie', 'Moreau', '0611223344', 'julie@exemple.fr', null);
  if j->>'erreur' is null then raise exception 'ÉCHEC : une réservation sans code a été acceptée'; end if;
end $$;
reset role;

-- Le bon code (on le remplace par un code connu, puisque le vrai n'est que dans l'e-mail)
do $$ begin
  if (select count(*) from net.envoyes where body->'to'->0->>'email' = 'julie@exemple.fr' and body->>'subject' like '%code%') <> 1 then
    raise exception 'ÉCHEC : l''e-mail avec le code n''est pas parti';
  end if;
  if (select essais from codes_email where email = 'julie@exemple.fr') <> 2 then raise exception 'ÉCHEC : les essais ratés doivent être comptés'; end if;
end $$;
update codes_email set code_hash = md5('julie@exemple.fr:123456') where email = 'julie@exemple.fr';

set role anon;
do $$
declare m date := (select mardi from t) + 7; j json;
begin
  j := reserver((select p from t), (m + time '09:30') at time zone 'Europe/Paris', 'Julie', 'Moreau', '0611223344', 'julie@exemple.fr', '123456');
  if j->>'erreur' is not null then raise exception 'ÉCHEC : le bon code est refusé : %', j->>'erreur'; end if;
end $$;
reset role;

do $$ begin
  if not exists (select 1 from net.envoyes where body->'to'->0->>'email' = 'pro@exemple.fr') then
    raise exception 'ÉCHEC : la pro doit être prévenue d''une nouvelle demande';
  end if;
end $$;

-- La pro accepte : la cliente reçoit la confirmation avec l'adresse
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
update rdv set statut = 'a_venir' where cliente_id = (select id from clientes where prenom = 'Julie');
do $$ begin
  if (select count(*) from fidelite) <> 3 then raise exception 'ÉCHEC : la pro doit voir ses niveaux de fidélité'; end if;
end $$;
reset role;
do $$ begin
  if not exists (select 1 from net.envoyes where body->'to'->0->>'email' = 'julie@exemple.fr' and body->>'textContent' like '%12 rue Secrète%') then
    raise exception 'ÉCHEC : la confirmation doit contenir l''adresse';
  end if;
end $$;

\echo 'Ajouts V1 : toutes les vérifications sont passées ✅'

-- ---------- Points 6 à 9 ----------
-- Un créneau ouvert en plus un dimanche (fermé d'habitude) devient réservable ; les avis sont publics, pas les masqués
insert into ouvertures (debut, fin) select (mardi + 5 + time '10:00') at time zone 'Europe/Paris', (mardi + 5 + time '12:00') at time zone 'Europe/Paris' from t;
insert into avis (prenom, note, texte, visible) values ('Cachée', 1, 'avis masqué', false);
set role anon;
do $$
declare dim date := (select mardi from t) + 5;
begin
  if (select count(*) from creneaux((select p from t), dim, dim)) <> 3 then
    raise exception 'ÉCHEC : 3 créneaux attendus dans l''ouverture du dimanche (10h, 10h30, 11h), trouvé %', (select count(*) from creneaux((select p from t), dim, dim));
  end if;
  if json_array_length(catalogue()->'avis') <> 1 then raise exception 'ÉCHEC : seuls les avis visibles sont publics'; end if;
  if catalogue()::text like '%avis masqué%' then raise exception 'ÉCHEC : un avis masqué est public'; end if;
end $$;
do $$ begin
  perform * from avis;
  raise exception 'ÉCHEC : sans compte, on ne doit pas lire la table des avis';
exception when insufficient_privilege then null; end $$;
do $$ begin
  perform envoyer_rappels();
  raise exception 'ÉCHEC : sans compte, on ne doit pas lancer les rappels';
exception when insufficient_privilege then null; end $$;
reset role;

-- Rappel : un RDV confirmé demain reçoit un seul rappel
insert into rdv (cliente_id, prestation_nom, debut, fin, prix, statut)
  select id, 'Dépose', now() + interval '24 hours', now() + interval '25 hours', 15, 'a_venir' from clientes where prenom = 'Camille';
do $$ begin
  if envoyer_rappels() <> 1 then raise exception 'ÉCHEC : un rappel attendu'; end if;
  if envoyer_rappels() <> 0 then raise exception 'ÉCHEC : le rappel ne doit partir qu''une fois'; end if;
end $$;

\echo 'Points 6 à 9 : toutes les vérifications sont passées ✅'

-- ---------- Sauvegarde / restauration ----------
-- Une sauvegarde faite maintenant, puis une cliente et son RDV supprimés par erreur
create temp table sauvegarde as select jsonb_build_object(
  'prestations', (select jsonb_agg(to_jsonb(x)) from prestations x),
  'clientes', (select jsonb_agg(to_jsonb(x)) from clientes x),
  'rdv', (select jsonb_agg(to_jsonb(x)) from rdv x),
  'avis', (select jsonb_agg(to_jsonb(x)) from avis x)) as d;
grant select on sauvegarde to anon, authenticated;
create temp table avant as select (select count(*) from clientes) c, (select count(*) from rdv) r, (select count(*) from prestations) p;
grant select on avant to authenticated;
create temp table camille as select id from clientes where prenom = 'Camille';
grant select on camille to authenticated;
delete from rdv where id = (select id from rdv where cliente_id = (select id from camille) limit 1);
delete from clientes where prenom = 'Camille';   -- ses autres RDV restent, sans cliente
update prestations set prix = 99 where id = (select p from t);

set role anon;
do $$ begin
  perform restaurer((select d from sauvegarde));
  raise exception 'ÉCHEC : sans compte, on ne doit pas restaurer';
exception when insufficient_privilege then null; end $$;
reset role;
set role authenticated;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
do $$ begin
  perform restaurer((select d from sauvegarde));
  raise exception 'ÉCHEC : un compte qui n''est pas la pro ne doit pas restaurer';
exception when insufficient_privilege then null; end $$;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$
declare b jsonb := restaurer((select d from sauvegarde));
begin
  if (select count(*) from clientes) <> (select c from avant) then raise exception 'ÉCHEC : la cliente supprimée doit revenir (%)', b; end if;
  if (select count(*) from rdv) <> (select r from avant) then raise exception 'ÉCHEC : les RDV supprimés doivent revenir (%)', b; end if;
  if (select count(*) from prestations) <> (select p from avant) then raise exception 'ÉCHEC : pas de doublon de prestation'; end if;
  if (select prix from prestations where id = (select p from t)) <> 99 then raise exception 'ÉCHEC : la restauration ne doit pas écraser ce qui existe'; end if;
  if exists (select 1 from rdv where cliente_id is null and id in (select (x->>'id')::uuid from jsonb_array_elements((select d from sauvegarde)->'rdv') x where x->>'cliente_id' is not null))
    then raise exception 'ÉCHEC : les RDV doivent retrouver leur cliente'; end if;
  if (b->>'clientes')::int <> 1 then raise exception 'ÉCHEC : bilan inattendu %', b; end if;
end $$;
-- Après une restauration, on peut encore ajouter une prestation (compteur remis à jour)
insert into prestations (nom, prix, duree_min) values ('Après restauration', 10, 30);
reset role;

\echo 'Sauvegarde : toutes les vérifications sont passées ✅'
