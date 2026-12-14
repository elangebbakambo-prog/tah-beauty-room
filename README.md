# TAH Beauty Room

Appli web de réservation et de suivi des encaissements pour TAH Beauty Room (extensions et rehaussement de cils, Mérignac – Bordeaux).
HTML, CSS et JavaScript sans framework, avec Supabase (base de données + connexion) et GitHub Pages (hébergement). **Coût : 0 €.**

- **`index.html` : la page des clientes** (lien à mettre dans la bio Instagram). Elles choisissent une prestation, un créneau libre, laissent leurs coordonnées et voient l'acompte à verser et comment le payer. L'adresse n'est **jamais** affichée : la pro l'envoie elle-même dans le message de confirmation.
- **`pro.html` : l'espace pro** (e-mail + mot de passe), installable sur l'écran d'accueil du téléphone :
  - **Agenda** jour / semaine. Fiche de chaque RDV : acompte reçu, reste payé (date et moyen), statut payé / en attente / à venir, bouton « Prestation faite », note (courbure, longueur, colle…), messages SMS / WhatsApp tout prêts (confirmation avec l'adresse, rappel la veille), modifier, annuler.
  - **Encaissements** par mois : encaissé (à la date de réception), en attente, à venir, et le total depuis janvier.
  - **Clientes** : recherche, fiche avec historique, paiements et notes, suppression (RGPD).
  - **Réglages** (sans développeur) : prestations, prix, durées, acompte oui/non et montant **par prestation**, horaires, fermetures et congés, texte de paiement de l'acompte, règle d'annulation, adresse privée, lien de réservation.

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

### 2. GitHub Pages (la mise en ligne)

Dépôt → **Settings → Pages** → Source : **Deploy from a branch**, branche `main`, dossier `/ (root)` → Save.
Une minute après : page clientes sur `https://<compte>.github.io/tah-beauty-room/`, espace pro sur `…/tah-beauty-room/pro.html`.

### 3. Sur son téléphone

Ouvrir `…/pro.html`, se connecter, puis **Partager → Sur l'écran d'accueil** (iPhone) ou **⋮ → Installer l'appli** (Android).
Dans **Réglages** : ses vraies prestations, horaires, texte de paiement de l'acompte (Wero, Lydia, IBAN), adresse et infos d'accès.

## Comment ça marche

- **Une réservation en ligne** crée la cliente (ou la retrouve par téléphone + prénom) et un RDV « à venir ». Le créneau est bloqué tout de suite. Si l'acompte n'arrive pas, la pro annule le RDV et le créneau se libère.
- **Créneaux libres** : dans les horaires, hors fermetures, sans chevaucher un autre RDV (avec la pause entre deux RDV), au moins X heures avant, au plus X jours à l'avance (réglable).
- **Statut de paiement** : *payé* = tout est reçu ; *en attente* = acompte demandé pas encore reçu, ou prestation passée pas encore réglée ; *à venir* = reste à encaisser le jour J.
- La pro peut ajouter un RDV à la main n'importe quand (même hors horaires), avec un avertissement s'il chevauche un autre.

## Sécurité et RGPD

- Les tables sont fermées (RLS). Seul un compte inscrit dans la table `pros` lit et modifie les données.
- La page publique n'utilise que 3 fonctions (`catalogue`, `creneaux`, `reserver`) : elle ne voit ni les autres clientes, ni les rendez-vous, ni l'adresse.
- On ne garde que le nécessaire : prénom, nom, téléphone, e-mail, rendez-vous, notes. Une cliente peut demander la suppression de sa fiche (bouton dans sa fiche).
- Aucune donnée de cliente n'est sur GitHub. Un export de la base se nomme `donnees-….sql` : le `.gitignore` le bloque.

## Les fichiers

| Fichier | Rôle |
| --- | --- |
| `index.html`, `reservation.js` | La page de réservation des clientes |
| `pro.html`, `pro.js` | L'espace pro |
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

- Rappels automatiques (SMS ou e-mail la veille).
- Paiement de l'acompte en ligne (Stripe).
