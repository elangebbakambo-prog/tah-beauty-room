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
    await page.getByRole("button", { name: "Semaine suivante" }).click();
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

  await page.getByRole("button", { name: "Confirmer la réservation" }).click();
  await expect(page.locator(".err")).toContainText("prénom");                   // formulaire vide refusé

  await page.getByLabel("Prénom").fill("Julie");
  await page.getByLabel("Nom", { exact: true }).fill("Moreau");
  await page.getByLabel("Téléphone").fill("06 11 22 33 44");
  await page.getByLabel("E-mail").fill("julie@exemple.fr");
  await page.getByRole("button", { name: "Confirmer la réservation" }).click();
  await expect(page.locator(".err")).toContainText("conseils");
  await page.getByLabel(/J'ai lu les conseils/).check();
  await page.getByRole("button", { name: "Confirmer la réservation" }).click();

  await expect(page.getByText("Demande enregistrée")).toBeVisible();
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
  await page.getByRole("button", { name: "Confirmer la réservation" }).click();
  await expect(page.getByText("Demande enregistrée")).toBeVisible();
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
  await expect(page.getByRole("button", { name: "Jour" })).toBeVisible();
}

test("La pro voit sa journée et note un paiement", async ({ page }) => {
  await connexion(page);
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
  await page.locator(".onglets").getByRole("button", { name: "Encaissements" }).click();
  await expect(page.getByRole("heading", { name: "Suivi des encaissements" })).toBeVisible();
  await expect(page.locator(".liste").filter({ hasText: "Espèces" })).toContainText("Inès Bernard");

  // Fiche cliente : historique et note
  await page.locator(".onglets").getByRole("button", { name: "Clientes" }).click();
  await page.getByPlaceholder("Rechercher").fill("ines");
  await expect(page.locator("#liste-clientes button")).toHaveCount(1);
  await page.locator("#liste-clientes button").click();
  await expect(page.locator(".feuille")).toContainText("Dépose rapide");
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
  await page.getByLabel("Nom", { exact: true }).fill("Teinture des cils");
  await page.getByLabel("Prix (€)").fill("20");
  await page.getByLabel("Durée (min)").fill("30");
  await page.getByLabel("Demander un acompte").check();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.locator(".err")).toContainText("montant de l'acompte");
  await page.getByLabel("Montant de l'acompte (€)").fill("5");
  await page.getByRole("button", { name: "Enregistrer" }).click();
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
