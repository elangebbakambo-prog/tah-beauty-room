// La page cadeau : boîte, mini-jeu, installation, comptes.
const { test, expect } = require("@playwright/test");

// Touche l'écran quand la pince est (ou n'est pas) sur le point doré
const toucher = (page, juste = true) => page.evaluate(juste => new Promise(fin => {
  const o = document.querySelector("#oeil");
  const voir = () => {
    const ecart = Math.abs(o.dataset.t - o.dataset.cible);
    if (juste ? ecart < 0.03 : ecart > 0.3) {
      document.querySelector("#table").dispatchEvent(new PointerEvent("pointerdown", { isPrimary: true, button: 0, bubbles: true }));
      setTimeout(fin, juste ? 200 : 500);
    } else requestAnimationFrame(voir);
  };
  voir();
}), juste);

test("Elle ouvre le cadeau, pose les 9 bouquets et découvre l'appli", async ({ page }) => {
  test.setTimeout(90000);
  const erreurs = []; page.on("pageerror", e => erreurs.push(e.message));
  await page.goto("/cadeau/");
  await page.getByRole("button", { name: "Ouvrir le cadeau" }).click();
  await expect(page.getByRole("heading", { name: "Une petite pose ?" })).toBeVisible();
  await toucher(page, false);                                                   // raté : rien n'est posé
  await expect(page.locator("#points .bien, #points .parfait")).toHaveCount(0);
  for (let k = 1; k <= 9; k++) {
    await toucher(page);
    await expect(page.locator("#points .bien, #points .parfait")).toHaveCount(k);
  }
  await expect(page.getByRole("heading", { name: "Ton appli est là" })).toBeVisible({ timeout: 10000 });
  await page.getByRole("link", { name: "La mettre sur mon téléphone" }).click();
  await expect(page.getByText("Vérifie que tu es dans Chrome")).toBeVisible();   // téléphone Android détecté
  await page.getByRole("button", { name: "iPhone" }).click();
  await expect(page.getByText("Vérifie que tu es dans Safari")).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("Passer le jeu, cocher une étape, revenir plus tard, préparer le message", async ({ page }) => {
  await page.addInitScript(() => { navigator.share = async d => { window.partage = d.text; }; });
  await page.goto("/cadeau/");
  await page.getByRole("button", { name: "Ouvrir le cadeau" }).click();
  await page.getByRole("button", { name: "Passer le jeu" }).click();
  await page.getByRole("link", { name: "La mettre sur mon téléphone" }).click();
  await page.getByRole("link", { name: "C'est fait, la suite" }).click();
  await page.getByRole("checkbox", { name: /Crée ton compte Supabase/ }).check();
  await page.goto("/cadeau/?retour");
  await page.getByRole("link", { name: "Reprendre où j'en étais" }).click();
  await expect(page.getByRole("checkbox", { name: /Crée ton compte Supabase/ })).toBeChecked();
  await page.getByRole("button", { name: "Préparer mon message" }).click();
  await expect(page.locator("#err")).toBeVisible();                              // e-mail vide refusé
  await page.getByLabel("L'e-mail que tu as utilisé").fill("test@exemple.fr");
  await page.getByRole("button", { name: "Préparer mon message" }).click();
  const texte = await page.evaluate(() => window.partage);
  expect(texte).toContain("✅ compte Supabase");
  expect(texte).toContain("⏳ compte Brevo");
  expect(texte).toContain("test@exemple.fr");
});

test("L'installation depuis la page cadeau ouvre bien l'espace pro", async ({ page, request }) => {
  await page.goto("/cadeau/");
  const adresse = await page.evaluate(() => document.querySelector('link[rel="manifest"]').href);
  const m = await (await request.get(adresse)).json();
  expect(new URL(m.start_url, adresse).pathname).toBe("/pro.html");
});
