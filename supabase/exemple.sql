-- Données d'exemple pour démarrer (prix et durées INVENTÉS : à remplacer dans Réglages).
-- À coller dans Supabase → SQL Editor APRÈS schema.sql, une seule fois.
-- Ensuite, tout se modifie depuis l'appli (onglet Réglages), sans développeur.

update reglages set
  conseils = E'Venez sans maquillage : pas de mascara, eyeliner ou corps gras sur les yeux.\nDéjà des extensions ? Au-delà de 3 semaines, une dépose sera nécessaire.\nPlus de 15 min de retard : le rendez-vous pourra être annulé.\nÉvitez café et energy drinks avant le rendez-vous.',
  paiement_acompte = 'Par Wero ou Lydia au [TON NUMÉRO], ou par virement (IBAN : [TON IBAN]). Indique ton prénom en référence.',
  regle_annulation = 'L''acompte est conservé en cas d''annulation moins de 48 h avant le rendez-vous.'
where id = 1;

insert into prestations (nom, description, prix, duree_min, acompte, acompte_montant, ordre)
select * from (values
  ('Pose cil à cil',              '', 55.00, 120, true,  15.00, 1),
  ('Pose volume russe',           '', 75.00, 150, true,  20.00, 2),
  ('Remplissage (moins de 3 sem.)','', 40.00,  75, false,  0.00, 3),
  ('Rehaussement de cils',        '', 45.00,  60, true,  10.00, 4),
  ('Dépose',                      '', 15.00,  30, false,  0.00, 5)
) v where not exists (select 1 from prestations);

insert into horaires (jour, debut, fin)
select * from (values
  (1, time '09:30', time '19:30'), (2, time '09:30', time '19:30'), (3, time '09:30', time '19:30'),
  (4, time '09:30', time '19:30'), (5, time '09:30', time '19:30'), (6, time '09:30', time '16:00')
) v where not exists (select 1 from horaires);

insert into fidelite (poses_min, nom, avantage)
select * from (values
  (0, 'Niveau 1', ''),
  (3, 'Niveau 2', '-5 € sur le remplissage'),
  (8, 'Niveau 3', 'Un rehaussement offert')
) v where not exists (select 1 from fidelite);

insert into avis (prenom, note, texte, le)
select * from (values ('Camille D.', 5, 'Pose magnifique et très naturelle, je recommande !', current_date - 20)) v
where not exists (select 1 from avis);
