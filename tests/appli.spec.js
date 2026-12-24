// L'appli en vrai, dans un navigateur de téléphone, en mode démo (sans toucher à la vraie base).
const { test, expect } = require("@playwright/test");

const DEMO_CFG = `window.TAH = { supabaseUrl: "", supabaseKey: "" };`;

test.beforeEach(async ({ page }) => {
  await page.route("**/config.js", r => r.fulfill({ contentType: "text/javascript", body: DEMO_CFG }));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  page.erreurs = [];
  page.on("pageerror", e => page.erreurs.push(e.message));
});
test.afterEach(async ({ page }) => { expect(page.erreurs, "erreurs JavaScript").toEqual([]); });

// Choisit le premier créneau libre (en avançant de semaine si besoin)
async function premierCreneau(page) {
  for (let i = 0; i < 4; i++) {
    await expect(page.getByText("Recherche des créneaux…")).toHaveCount(0);
    if (await page.locator(".heure").count()) break;
    await page.getByRole("button", { name: "Semaine suivante", exact: true }).click();
  }
  const h = page.locator(".heure").first();
  const libelle = await h.textContent();
  await h.click();
  return libelle;
}

test("Une cliente réserve une pose avec acompte", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("bienvenue chez moi")).toBeVisible();
  await expect(page.getByText("Venez sans maquillage")).toBeVisible();
  await expect(page.locator("body")).not.toContainText("rue des Exemples");     // l'adresse n'est jamais sur la page publique
  await page.getByRole("button", { name: "Réserver un rendez-vous" }).click();
  await page.getByRole("button", { name: /Pose cil à cil/ }).click();
  await premierCreneau(page);
  await page.getByRole("button", { name: "Continuer" }).click();

  await page.getByRole("button", { name: "Recevoir mon code" }).click();
  await expect(page.locator(".err")).toContainText("prénom");                   // formulaire vide refusé

  await page.getByLabel("Prénom").fill("Julie");
  await page.getByLabel("Nom", { exact: true }).fill("Moreau");
  await page.getByLabel("Téléphone").fill("06 11 22 33 44");
  await page.getByLabel("E-mail").fill("julie@exemple.fr");
  await page.getByRole("button", { name: "Recevoir mon code" }).click();
  await expect(page.locator(".err")).toContainText("conseils");
  await page.getByLabel(/J'ai lu les conseils/).check();
  await page.getByRole("button", { name: "Recevoir mon code" }).click();

  // Code reçu par e-mail (en démo : 123456)
  await expect(page.getByRole("heading", { name: "Votre code" })).toBeVisible();
  await page.getByLabel("Code reçu par e-mail").fill("111111");
  await page.getByRole("button", { name: "Envoyer ma demande" }).click();
  await expect(page.locator(".err")).toContainText("Code incorrect");
  await page.getByLabel("Code reçu par e-mail").fill("123456");
  await page.getByRole("button", { name: "Envoyer ma demande" }).click();

  await expect(page.getByText("Demande envoyée")).toBeVisible();
  await expect(page.getByText("Tahïs vous confirme")).toBeVisible();
  await expect(page.getByText("Acompte à verser")).toBeVisible();
  await expect(page.locator(".gros")).toHaveText("15 €");
  await expect(page.getByText(/Wero ou Lydia/)).toBeVisible();
  await expect(page.getByText("Reste à payer le jour du rendez-vous")).toContainText("40 €");
  await expect(page.locator("body")).not.toContainText("rue des Exemples");
});

test("Un créneau réservé n'est plus proposé", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Réserver un rendez-vous" }).click();
  await page.getByRole("button", { name: /Dépose/ }).click();
  const libelle = await premierCreneau(page);
  const jour = await page.locator(".jour.actif").getAttribute("data-j");
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.getByLabel("Prénom").fill("Léa");
  await page.getByLabel("Nom", { exact: true }).fill("Roux");
  await page.getByLabel("Téléphone").fill("0700000001");
  await page.getByLabel("E-mail").fill("lea@exemple.fr");
  await page.getByLabel(/J'ai lu les conseils/).check();
  await page.getByRole("button", { name: "Recevoir mon code" }).click();
  await page.getByLabel("Code reçu par e-mail").fill("123456");
  await page.getByRole("button", { name: "Envoyer ma demande" }).click();
  await expect(page.getByText("Demande envoyée")).toBeVisible();
  await expect(page.getByText("Pas d'acompte pour cette prestation")).toBeVisible();

  await page.getByRole("button", { name: "Retour à l'accueil" }).click();
  await page.getByRole("button", { name: "Réserver un rendez-vous" }).click();
  await page.getByRole("button", { name: /Dépose/ }).click();
  await expect(page.getByText("Recherche des créneaux…")).toHaveCount(0);
  if (await page.locator(`.jour[data-j="${jour}"]:not([disabled])`).count()) {
    await page.locator(`.jour[data-j="${jour}"]`).click();
    await expect(page.locator(".heure", { hasText: new RegExp("^" + libelle + "$") })).toHaveCount(0);
  }
});

async function connexion(page) {
  await page.goto("/pro.html");
  await page.getByLabel("E-mail").fill("pro@exemple.fr");
  await page.getByLabel("Mot de passe").fill("demo");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("heading", { name: "Bonjour Tahïs" })).toBeVisible();
}
const onglet = (page, nom) => page.locator(".onglets").getByRole("button", { name: nom }).click();

test("La pro voit sa journée et note un paiement", async ({ page }) => {
  await connexion(page);
  await onglet(page, "Agenda");
  await expect(page.locator(".rdv")).toHaveCount(2);                      // 2 RDV aujourd'hui dans la démo
  await expect(page.locator(".rdv").first()).toContainText("Sarah Petit");
  await page.locator(".rdv", { hasText: "Inès Bernard" }).click();        // dépose, pas d'acompte, 15 €
  await expect(page.getByRole("heading", { name: "Dépose" })).toBeVisible();
  await expect(page.locator(".feuille")).toContainText("Pas d'acompte");
  await page.getByRole("button", { name: "Prestation faite" }).click();
  await expect(page.locator(".feuille .ok")).toContainText("Prestation faite");
  await expect(page.locator(".feuille .pastille.attente")).toBeVisible();  // faite mais pas payée = en attente
  await page.locator(".feuille").getByLabel(/^Payé/).check();
  await expect(page.locator(".feuille .pastille.paye")).toBeVisible();
  await page.locator(".feuille").getByLabel("Moyen").selectOption("Espèces");
  await page.locator(".feuille textarea[name=note]").fill("Dépose rapide, cils naturels en bon état.");
  await page.getByRole("button", { name: "Enregistrer la note" }).click();
  await expect(page.locator(".message")).toContainText("Note enregistrée");
  await page.getByRole("button", { name: "Retour" }).click();
  await expect(page.locator(".rdv", { hasText: "Inès Bernard" }).locator(".pastille.paye")).toBeVisible();

  // Encaissements : le paiement du jour est compté
  await onglet(page, "Chiffres");
  await expect(page.getByRole("heading", { name: "Chiffres" })).toBeVisible();
  await expect(page.locator(".liste").filter({ hasText: "Espèces" })).toContainText("Inès Bernard");

  // Fiche cliente : historique et note
  await page.locator(".onglets").getByRole("button", { name: "Clientes" }).click();
  await page.getByPlaceholder("Rechercher").fill("ines");
  await expect(page.locator("#liste-clientes button")).toHaveCount(1);
  await page.locator("#liste-clientes button").click();
  await expect(page.locator(".feuille")).toContainText("Dépose");
});

test("La pro ajoute un rendez-vous à la main pour une nouvelle cliente", async ({ page }) => {
  await connexion(page);
  await page.getByRole("button", { name: "Nouveau rendez-vous" }).click();
  await page.getByLabel("Cliente").selectOption("nouvelle");
  await page.getByLabel("Prénom").fill("Nora");
  await page.getByLabel("Nom", { exact: true }).fill("Diallo");
  await page.getByLabel("Téléphone").fill("0655443322");
  await page.getByLabel("Prestation").selectOption({ label: "Rehaussement de cils" });
  await expect(page.getByLabel("Prix (€)")).toHaveValue("45");
  await expect(page.getByLabel(/Acompte demandé/)).toHaveValue("10");
  const demain = new Date(Date.now() + 86400000).toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });
  await page.getByLabel("Date").fill(demain);
  await page.getByLabel("Heure").fill("18:30");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("heading", { name: "Rehaussement de cils" })).toBeVisible();
  await expect(page.locator(".feuille")).toContainText("Nora Diallo");
  await expect(page.locator(".feuille .pastille.attente")).toBeVisible();   // acompte pas encore reçu
  await page.locator(".feuille").getByLabel(/Acompte reçu/).check();
  await expect(page.locator(".feuille .pastille.avenir")).toBeVisible();
  // Le message de confirmation contient l'adresse
  const sms = await page.locator(".feuille a", { hasText: "SMS" }).nth(1).getAttribute("href");
  expect(decodeURIComponent(sms)).toContain("rue des Exemples");
});

test("Réglages : une prestation modifiée apparaît sur la page de réservation", async ({ page }) => {
  await connexion(page);
  await page.locator(".onglets").getByRole("button", { name: "Réglages" }).click();
  await page.getByText("Prestations", { exact: true }).click();
  await page.getByRole("button", { name: /Ajouter une prestation/ }).click();
  await page.locator(".feuille").getByLabel("Nom", { exact: true }).fill("Teinture des cils");
  await page.getByLabel("Prix (€)").fill("20");
  await page.getByLabel("Durée (min)").fill("30");
  await page.getByLabel("Demander un acompte").check();
  await page.locator(".feuille").getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.locator(".err")).toContainText("montant de l'acompte");
  await page.getByLabel("Montant de l'acompte (€)").fill("5");
  await page.locator(".feuille").getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Teinture des cils")).toBeVisible();

  // Fermeture : une journée entière
  await page.getByText("Fermetures & congés").click();
  await expect(page.getByText("Aucune fermeture prévue.")).toBeVisible();

  await page.goto("/");
  await page.getByRole("button", { name: "Réserver un rendez-vous" }).click();
  await expect(page.getByRole("button", { name: /Teinture des cils/ })).toContainText("acompte 5 €");
});

test("Sans connexion, l'espace pro ne montre aucune donnée", async ({ page }) => {
  await page.goto("/pro.html");
  await expect(page.getByRole("button", { name: "Se connecter" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText("Camille");
});

test("La pro valide une demande en ligne depuis l'accueil", async ({ page }) => {
  await connexion(page);
  await expect(page.getByText("1 demande à valider")).toBeVisible();
  await page.locator(".rdv", { hasText: "Léa Martin" }).click();
  await expect(page.locator(".feuille")).toContainText("Demande à valider");
  await page.getByRole("button", { name: "Accepter" }).click();
  await expect(page.locator(".message")).toContainText("Demande acceptée");
  await expect(page.locator(".feuille")).not.toContainText("Demande à valider");
  await page.getByRole("button", { name: "Retour" }).click();
  await expect(page.getByText("demande à valider")).toHaveCount(0);
});

test("Fiche cliente : petits détails, fidélité, parrainage et schéma de la dernière pose", async ({ page }) => {
  await connexion(page);
  await onglet(page, "Clientes");
  await page.locator("#liste-clientes button", { hasText: "Camille" }).click();
  const f = page.locator(".feuille");
  await expect(f).toContainText("@camille.d");
  await expect(f).toContainText("Niveau 2 · 4 poses");
  await expect(f).toContainText("Parrainée par Sarah Petit");
  await expect(f).toContainText("Thé vert");
  await expect(f.locator("svg[aria-label^='Schéma de la pose']")).toBeVisible();
  // Compléter la fiche : allergies sans accord refusées
  await page.getByRole("button", { name: "Compléter la fiche" }).click();
  await page.getByLabel("Boisson préférée").fill("Café");
  await page.locator("input[name=allergies_accord]").uncheck();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.locator(".err")).toContainText("accord");
  await page.locator("input[name=allergies_accord]").check();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(f).toContainText("Café");
});

test("Schéma de la pose : ajouter une zone et enregistrer", async ({ page }) => {
  await connexion(page);
  await page.locator(".rdv", { hasText: "Sarah Petit" }).first().click();
  await page.getByRole("button", { name: "Remplir le schéma" }).click();
  await expect(page.locator(".zone")).toHaveCount(5);
  await page.getByRole("button", { name: "+ Ajouter une zone" }).click();
  await expect(page.locator(".zone")).toHaveCount(6);
  await page.locator("input[name=l5]").fill("13");
  await page.locator("select[name=c5]").selectOption("D");
  await page.getByLabel("Diamètre / épaisseur").fill("0,05");
  await page.getByRole("button", { name: "Enregistrer le schéma" }).click();
  await expect(page.locator(".message")).toContainText("Schéma enregistré");
  await expect(page.locator(".feuille svg[aria-label*='13 mm D']")).toBeVisible();
  await expect(page.locator(".feuille")).toContainText("diamètre 0,05");
});

test("Réglages : ajouter un niveau de fidélité", async ({ page }) => {
  await connexion(page);
  await onglet(page, "Réglages");
  await page.getByText("Fidélité", { exact: true }).click();
  const form = page.locator("form[data-f=niveau]");
  await form.getByLabel("Nom", { exact: true }).fill("Niveau VIP");
  await form.getByLabel("Dès (poses)").fill("15");
  await form.getByRole("button", { name: "Ajouter" }).click();
  await expect(page.getByText("Dès 15 poses")).toBeVisible();
});

test("Vitrine : avis clients en étoiles et page « vos données »", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Avis clients" })).toBeVisible();
  await expect(page.locator(".avis")).toHaveCount(3);
  await expect(page.getByText("4,7 · 3 avis")).toBeVisible();
  await page.getByRole("button", { name: "Mentions légales & vos données" }).click();
  await expect(page.getByText("Vos droits")).toBeVisible();
  await expect(page.getByText("SIRET")).toBeVisible();
  await page.getByRole("button", { name: "Retour", exact: true }).click();
  await expect(page.getByText("bienvenue chez moi")).toBeVisible();
});

test("Agenda : un créneau bloqué n'est plus réservable, un créneau ouvert en plus l'est", async ({ page }) => {
  await connexion(page);
  // Le dimanche de la semaine prochaine (fermé d'habitude), à l'heure de Paris
  const dim = await page.evaluate(() => ajouterJours(lundiDe(aujourdhui()), 13));
  await onglet(page, "Agenda");
  await page.getByRole("button", { name: "Ouvrir un créneau" }).click();
  await page.locator(".feuille").getByLabel("Jour").fill(dim);
  await page.locator(".feuille").getByLabel("De", { exact: true }).fill("10:00");
  await page.locator(".feuille").getByLabel("À", { exact: true }).fill("11:00");
  await page.locator(".feuille").getByRole("button", { name: "Ouvrir", exact: true }).click();
  await expect(page.getByText("Ouvert en plus")).toBeVisible();

  await page.goto("/");
  await page.getByRole("button", { name: "Réserver un rendez-vous" }).click();
  await page.getByRole("button", { name: /Dépose/ }).click();
  await expect(page.getByText("Recherche des créneaux…")).toHaveCount(0);
  await page.getByRole("button", { name: "Semaine suivante", exact: true }).click();
  await expect(page.getByText("Recherche des créneaux…")).toHaveCount(0);
  await expect(page.locator(`.jour[data-j="${dim}"]`)).toBeEnabled();
  await page.locator(`.jour[data-j="${dim}"]`).click();
  await expect(page.locator(".heure")).toHaveText(["10h00", "10h30"]);

  // On bloque 10h-10h30 : il ne reste que 10h30
  await page.goto("/pro.html");
  await onglet(page, "Agenda");
  await page.getByRole("button", { name: "Bloquer un créneau" }).click();
  await page.locator(".feuille").getByLabel("Jour").fill(dim);
  await page.locator(".feuille").getByLabel("De", { exact: true }).fill("10:00");
  await page.locator(".feuille").getByLabel("À", { exact: true }).fill("10:30");
  await page.locator(".feuille").getByRole("button", { name: "Bloquer", exact: true }).click();
  await expect(page.locator(".bloc-ferme")).toBeVisible();
  await page.goto("/");
  await page.getByRole("button", { name: "Réserver un rendez-vous" }).click();
  await page.getByRole("button", { name: /Dépose/ }).click();
  await expect(page.getByText("Recherche des créneaux…")).toHaveCount(0);
  await page.getByRole("button", { name: "Semaine suivante", exact: true }).click();
  await expect(page.getByText("Recherche des créneaux…")).toHaveCount(0);
  await page.locator(`.jour[data-j="${dim}"]`).click();
  await expect(page.locator(".heure")).toHaveText(["10h30"]);
});

test("Réglages : ajouter un avis puis le masquer", async ({ page }) => {
  await connexion(page);
  await onglet(page, "Réglages");
  await page.getByText("Avis clients", { exact: true }).click();
  const form = page.locator("form[data-f=avis]");
  await form.getByLabel("Prénom").fill("Nora D.");
  await form.getByLabel("Avis").fill("Trop contente du résultat !");
  await form.getByRole("button", { name: "Ajouter" }).click();
  await expect(page.getByText("Trop contente du résultat !")).toBeVisible();
  await page.goto("/");
  await expect(page.getByText("· 4 avis")).toBeVisible();
});

test("Réglages : le QR code mène à la page de réservation", async ({ page }) => {
  await connexion(page);
  await onglet(page, "Réglages");
  const img = page.getByRole("img", { name: "QR code vers la page de réservation" });
  await expect(img).toBeVisible();
  expect(await img.evaluate(i => i.naturalWidth)).toBe(1000);
});

test("Réglages : sauvegarder, supprimer une cliente par erreur, puis la restaurer", async ({ page }) => {
  await connexion(page);
  await onglet(page, "Réglages");
  const [telechargement] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Sauvegarder mes données" }).click()]);
  expect(telechargement.suggestedFilename()).toMatch(/^tah-sauvegarde-\d{4}-\d\d-\d\d\.json$/);
  const fichier = await telechargement.path();
  const contenu = JSON.parse(require("fs").readFileSync(fichier, "utf8"));
  expect(contenu.appli).toBe("tah-beauty-room");
  expect(contenu.donnees.clientes.length).toBe(4);
  await expect(page.getByText(/Dernière sauvegarde :/)).toBeVisible();

  await onglet(page, "Clientes");
  await page.locator("#liste-clientes button", { hasText: "Inès" }).click();
  await page.getByRole("button", { name: "Supprimer la cliente" }).click();
  await page.getByRole("button", { name: "Appuie encore pour supprimer" }).click();
  await expect(page.locator("#liste-clientes button", { hasText: "Inès" })).toHaveCount(0);

  await onglet(page, "Réglages");
  await page.locator('input[data-a="restaurer"]').setInputFiles(fichier);
  await expect(page.locator(".message")).toContainText("1 élément remis en place");
  await onglet(page, "Clientes");
  await page.locator("#liste-clientes button", { hasText: "Inès" }).click();
  expect(await page.locator(".feuille .ligne-histo").count()).toBe(contenu.donnees.rdv.filter(r => r.cliente_id === "demo-c2").length);
});
