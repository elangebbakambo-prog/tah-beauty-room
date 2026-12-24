# TAH Beauty Room

Appli web de réservation et de suivi des encaissements pour TAH Beauty Room (extensions et rehaussement de cils, Mérignac – Bordeaux).
HTML, CSS et JavaScript sans framework, avec Supabase (base de données + connexion) et GitHub Pages (hébergement). **Coût : 0 €.**

- **`index.html` : la page des clientes** (lien à mettre dans la bio Instagram). Elles choisissent une prestation, un créneau libre, laissent leurs coordonnées, confirment avec un **code reçu par e-mail**, et envoient une **demande**. La pro l'accepte ou la refuse ; la cliente reçoit alors un e-mail (avec l'adresse si c'est accepté). L'adresse n'est **jamais** affichée sur la page.
- **`pro.html` : l'espace pro** (e-mail + mot de passe), installable sur l'écran d'accueil du téléphone :
  - **Accueil** : « Bonjour … », demandes à valider, RDV du jour, chiffre d'affaires de la semaine, clientes à venir avec leur niveau de fidélité.
  - **Agenda** jour / semaine, avec **Bloquer un créneau** (plus de réservation en ligne sur ce moment) et **Ouvrir un créneau** (réservable en plus des horaires). Fiche de chaque RDV : acompte reçu, reste payé (date et moyen), statut payé / en attente / à venir, bouton « Prestation faite », note (courbure, longueur, colle…), messages SMS / WhatsApp tout prêts (confirmation avec l'adresse, rappel la veille), modifier, annuler.
  - **Schéma de la pose (mapping de l'œil)** sur chaque RDV : 5 zones par défaut (on en ajoute ou retire), longueur en mm et courbure par zone, diamètre. Le schéma de la pose précédente est proposé automatiquement.
  - **Chiffres** par semaine, mois ou année : chiffre d'affaires et nombre de poses honorées, encaissé (à la date de réception), en attente, à venir.
  - **Clientes** : recherche, fiche complète (photo, Instagram, anniversaire, boisson, ce qu'elle aime, allergies avec son accord, parrainage, niveau de fidélité, dernière pose avec son schéma, historique), suppression (RGPD).
  - **Réglages** (sans développeur) : son prénom, les avis clients affichés sur la vitrine (ajouter, masquer), les photos des prestations, les mentions légales, l'e-mail où recevoir les demandes, niveaux de fidélité (nombre de poses → niveau + avantage), prestations, prix, durées, acompte oui/non et montant **par prestation**, horaires, fermetures et congés, texte de paiement de l'acompte, règle d'annulation, adresse privée, lien de réservation.

Tant que `config.js` est vide, l'appli tourne en **mode démo** : données inventées, gardées sur le téléphone. Pratique pour la montrer avant de brancher Supabase. En démo, n'importe quel e-mail et mot de passe ouvre l'espace pro.

> Vocabulaire : c'est un **suivi des encaissements**, pas un logiciel de caisse (un logiciel de caisse est encadré par la loi).

## Mise en route (une seule fois)

### 1. Supabase (la base de données)

1. Crée un compte sur [supabase.com](https://supabase.com), puis **New project** : nom `tah-beauty-room`, région **Europe (Paris ou Frankfurt)**, un mot de passe de base solide (garde-le dans ton gestionnaire, il ne va jamais dans le code).
2. **SQL Editor → New query** : colle tout `supabase/schema.sql`, puis **Run**.
3. Nouvelle requête : colle `supabase/exemple.sql`, puis **Run** (prestations et horaires d'exemple, modifiables ensuite dans l'appli).
4. **Authentication → Sign In / Providers** : désactive **Allow new users to sign up** (personne ne doit pouvoir se créer un compte).
5. **Authentication → Users → Add user → Create new user** : son e-mail et un mot de passe, coche **Auto Confirm User**.
6. **SQL Editor** : autorise ce compte à ouvrir l'espace pro (remplace l'e-mail) :
   ```sql
   insert into pros (user_id) select id from auth.users where email = 'son-email@exemple.fr';
   ```
7. **Project Settings → API Keys** : copie l'**URL du projet** et la clé **publishable** (`sb_publishable_…`) dans `config.js`. Jamais la clé `secret`.

### 1 bis. Les e-mails (code de confirmation, demandes, confirmations)

Tant que cette étape n'est pas faite, l'appli marche quand même : les clientes envoient leur demande sans code, et la pro les prévient par SMS.

1. Supabase → **Database → Extensions** : active **pg_net**.
2. Crée un compte gratuit sur [brevo.com](https://www.brevo.com) (300 e-mails par jour) avec l'e-mail du salon. Dans **Senders, domains & dedicated IPs**, ajoute et vérifie cette adresse comme expéditeur.
3. Brevo → **SMTP & API → API keys** → crée une clé (`xkeysib-…`).
4. Supabase → **SQL Editor** (la clé reste dans la base, jamais dans le code ni sur GitHub) :
   ```sql
   insert into envoi_cfg (id, brevo_cle, expediteur_email, expediteur_nom)
   values (1, 'xkeysib-…', 'email-du-salon@gmail.com', 'TAH Beauty Room')
   on conflict (id) do update set brevo_cle = excluded.brevo_cle, expediteur_email = excluded.expediteur_email, expediteur_nom = excluded.expediteur_nom;
   ```
5. Dans l'appli → **Réglages → Mon profil** : son prénom et l'e-mail où elle veut recevoir les nouvelles demandes.
6. **Rappels de la veille** : Supabase → **Database → Extensions** → active **pg_cron**, puis recolle `supabase/schema.sql` dans le SQL Editor. Chaque heure, les clientes dont le RDV confirmé est le lendemain reçoivent un rappel (une seule fois).
7. Dans **Réglages → Page de réservation**, remplis les **mentions légales** (nom, statut, SIRET, contact) : elles s'affichent sur la page « Mentions légales & vos données ».

### 2. GitHub Pages (la mise en ligne)

Dépôt → **Settings → Pages** → Source : **Deploy from a branch**, branche `main`, dossier `/ (root)` → Save.
Une minute après : page clientes sur `https://<compte>.github.io/tah-beauty-room/`, espace pro sur `…/tah-beauty-room/pro.html`.

### 3. Sur son téléphone

Ouvrir `…/pro.html`, se connecter, puis **Partager → Sur l'écran d'accueil** (iPhone) ou **⋮ → Installer l'appli** (Android).
Dans **Réglages** : ses vraies prestations, horaires, texte de paiement de l'acompte (Wero, Lydia, IBAN), adresse et infos d'accès.

## Sauvegarde

L'offre gratuite de Supabase ne fait pas de sauvegarde automatique. Dans **Réglages → Sauvegarde**, le bouton « Sauvegarder mes données » crée un fichier `tah-sauvegarde-AAAA-MM-JJ.json` (clientes, rendez-vous, encaissements, prestations, horaires…). Sur iPhone, choisir « Enregistrer dans Fichiers » (idéalement iCloud Drive). Une fois par mois suffit ; l'accueil le rappelle après 30 jours.

« Restaurer une sauvegarde » remet ce qui a été supprimé par erreur. Rien n'est effacé ni écrasé. Si tu colles une nouvelle version de `schema.sql`, la fonction `restaurer` est mise à jour avec.

## Comment ça marche

- **Une réservation en ligne** crée la cliente (ou la retrouve par téléphone + prénom) et une **demande**. Le créneau est bloqué tout de suite. La pro l'accepte (→ « à venir ») ou la refuse (→ annulé, le créneau se libère).
- **Fidélité** : le niveau se calcule tout seul d'après le nombre de RDV marqués « Prestation faite ».
- **Créneaux libres** : dans les horaires, hors fermetures, sans chevaucher un autre RDV (avec la pause entre deux RDV), au moins X heures avant, au plus X jours à l'avance (réglable).
- **Statut de paiement** : *payé* = tout est reçu ; *en attente* = acompte demandé pas encore reçu, ou prestation passée pas encore réglée ; *à venir* = reste à encaisser le jour J.
- La pro peut ajouter un RDV à la main n'importe quand (même hors horaires), avec un avertissement s'il chevauche un autre.

## Sécurité et RGPD

- Les tables sont fermées (RLS). Seul un compte inscrit dans la table `pros` lit et modifie les données.
- La page publique n'utilise que 3 fonctions (`catalogue`, `creneaux`, `reserver`) : elle ne voit ni les autres clientes, ni les rendez-vous, ni l'adresse.
- On ne garde que le nécessaire. Les allergies (donnée de santé) ne sont enregistrées que si la case « la cliente est d'accord » est cochée. Une cliente peut demander la suppression de sa fiche (bouton dans sa fiche).
- Les codes de confirmation sont gardés hachés, 15 minutes valables, 5 essais au plus, effacés après un jour.
- Aucune donnée de cliente n'est sur GitHub. Un export de la base se nomme `donnees-….sql` : le `.gitignore` le bloque.

## Les fichiers

| Fichier | Rôle |
| --- | --- |
| `index.html`, `reservation.js` | La page de réservation des clientes |
| `pro.html`, `pro.js` | L'espace pro |
| `cadeau/` | La page cadeau pour lui offrir l'appli : boîte à ouvrir, mini-jeu, installation, création de ses comptes. Liée depuis nulle part |
| `commun.js` | Dates (heure de Paris), montants, calcul des paiements, accès aux données (Supabase ou démo) |
| `demo.js` | Les données du mode démo |
| `style.css` | Le style. **Les couleurs de la marque sont en haut**, dans `:root` |
| `config.js` | Connexion Supabase (vide = mode démo) |
| `sw.js`, `manifest.webmanifest`, `icon-*.png` | Installation de l'espace pro sur le téléphone |
| `supabase/schema.sql` | La base : tables, sécurité, fonctions de réservation |
| `supabase/exemple.sql` | Prestations et horaires d'exemple (prix inventés) |
| `tests/` | Tests automatiques (navigateur, sécurité du code, sécurité de la base) |

## Tests

`npm install`, puis `npm test` (l'appli dans un navigateur de téléphone, en mode démo, et la sécurité du code).
Sur GitHub, chaque push lance aussi la vérification de la base (`tests/base.sql`) : ✅ ou ❌ dans l'onglet Actions.

## Plus tard

- Version 2 du cahier des charges : carte de fidélité dans le Wallet, messages anniversaire / créneau libéré, demande d'avis automatique, parrainage complet.
- Paiement de l'acompte en ligne (Stripe).
