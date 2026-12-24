// Vérifications de sécurité, sans navigateur : on lit les fichiers du site.
const { test, expect } = require("@playwright/test");
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const fichiers = ext => {
  const out = [];
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(f => {
    if ([".git", "node_modules", "tests", "test-results", "playwright-report"].includes(f.name)) return;
    const p = path.join(d, f.name);
    if (f.isDirectory()) walk(p); else if (p.endsWith(ext)) out.push(p);
  });
  walk(ROOT); return out;
};
const rel = p => path.relative(ROOT, p);
const lire = f => fs.readFileSync(f, "utf8");
const htmls = fichiers(".html"), jss = fichiers(".js"), sqls = fichiers(".sql");

test("Aucun fichier JavaScript n'a d'erreur de syntaxe", () => {
  for (const f of jss) execFileSync(process.execPath, ["--check", f]);
});

test("Pas de clé secrète Supabase ni de mot de passe dans le code", () => {
  for (const f of [...jss, ...htmls, ...sqls]) {
    const t = lire(f);
    expect(t, `${rel(f)} contient une clé secrète`).not.toMatch(/sb_secret_[A-Za-z0-9_-]+/);
    expect(t, `${rel(f)} contient une adresse de connexion à la base avec mot de passe`).not.toMatch(/postgres(ql)?:\/\/[^\s:]+:[^\s@]+@/);
    for (const [, payload] of t.matchAll(/eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+/g)) {
      let role = ""; try { role = JSON.parse(Buffer.from(payload, "base64url").toString()).role; } catch (e) {}
      expect(role, `${rel(f)} contient une clé service_role`).not.toBe("service_role");
    }
  }
  const cle = (lire(path.join(ROOT, "config.js")).match(/supabaseKey:\s*"([^"]*)"/) || [])[1] || "";
  expect(cle === "" || cle.startsWith("sb_publishable_") || cle.startsWith("eyJ"), "config.js doit contenir la clé publique, jamais la secrète").toBe(true);
});

test("Aucun script chargé depuis un autre site, ni écrit dans la page", () => {
  for (const f of htmls) {
    const ext = [...lire(f).matchAll(/<script\b[^>]*\bsrc="(https?:[^"]+)"/g)].map(m => m[1]);
    expect(ext, `${rel(f)} charge un script externe`).toEqual([]);
    expect(lire(f), `${rel(f)} a du JavaScript écrit directement dans la page`).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
  }
});

test("Les pages ont leur politique de sécurité (CSP)", () => {
  for (const page of ["index.html", "pro.html", "cadeau/index.html"]) {
    const csp = (lire(path.join(ROOT, page)).match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || "";
    expect(csp, `${page} doit avoir une Content-Security-Policy`).toContain("script-src 'self'");
    expect(csp).toContain("object-src 'none'");
  }
});

test("Les tables de la base sont fermées (RLS) et l'adresse n'est jamais publique", () => {
  const sql = lire(path.join(ROOT, "supabase/schema.sql"));
  const tables = [...sql.matchAll(/create table if not exists (\w+)/g)].map(m => m[1]);
  for (const t of tables) expect(sql, `la table ${t} doit avoir la RLS`).toMatch(new RegExp(`alter table ${t}\\s+enable row level security`));
  const catalogue = sql.slice(sql.indexOf("function catalogue"), sql.indexOf("function creneaux"));
  expect(catalogue).not.toMatch(/adresse|infos_acces/);
  const ouvertsAnon = [...sql.matchAll(/grant [^;]*;/gi)].map(m => m[0]).filter(g => /\banon\b/.test(g) && !/on function/i.test(g) && !/on schema/i.test(g));
  expect(ouvertsAnon, "aucune table ne doit être ouverte aux visiteurs sans compte").toEqual([]);
});

test("Le texte affiché ne parle pas de « logiciel de caisse »", () => {
  for (const f of [...jss, ...htmls]) expect(lire(f).toLowerCase(), rel(f)).not.toContain("logiciel de caisse");
});
