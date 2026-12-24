// Outils partagés par la page de réservation (index.html) et l'espace pro (pro.html) :
// dates à l'heure de Paris, montants, et l'accès aux données (Supabase, ou mode démo).

const CFG = window.TAH || {};
const DEMO_MODE = !CFG.supabaseUrl;
const TZ = "Europe/Paris";

// ---------- Texte ----------
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const euros = n => {
  const v = Math.round((+n || 0) * 100) / 100;
  return (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(".", ",")) + " €";
};
const duree = min => {
  const h = Math.floor(min / 60), m = min % 60;
  return h ? h + " h" + (m ? " " + String(m).padStart(2, "0") : "") : m + " min";
};

// ---------- Dates (toujours à l'heure de Paris, même si le téléphone est ailleurs) ----------
const _parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
function partsParis(d) { const o = {}; _parts.formatToParts(new Date(d)).forEach(p => (o[p.type] = p.value)); return o; }
const ymd = d => { const o = partsParis(d); return `${o.year}-${o.month}-${o.day}`; };         // "2026-12-15"
const hm = d => { const o = partsParis(d); return `${o.hour}:${o.minute}`; };                  // "09:30"
const heure = d => hm(d).replace(/^0/, "").replace(":", "h");                                  // "9h30"
const aujourdhui = () => ymd(new Date());
const _utc = s => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const ajouterJours = (s, n) => { const x = _utc(s); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const jourSemaine = s => _utc(s).getUTCDay() || 7;                                           // 1 = lundi … 7 = dimanche
const lundiDe = s => ajouterJours(s, 1 - jourSemaine(s));
// Une date + une heure « de Paris » → l'instant exact
function dateParis(jour, h = "00:00") {
  const [y, m, d] = jour.split("-").map(Number), [hh, mm] = h.split(":").map(Number);
  const voulu = Date.UTC(y, m - 1, d, hh, mm);
  let t = voulu;
  for (let i = 0; i < 3; i++) {
    const o = partsParis(t);
    t += voulu - Date.UTC(+o.year, +o.month - 1, +o.day, +o.hour, +o.minute);
  }
  return new Date(t);
}
const _f = opts => new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", ...opts });
const jourLong = s => _f({ weekday: "long", day: "numeric", month: "long" }).format(_utc(s));      // « mardi 15 décembre »
const jourCourt = s => _f({ weekday: "short" }).format(_utc(s)).replace(".", "").toUpperCase();   // « MAR »
const numJour = s => String(+s.slice(8, 10));
const moisLong = m => _f({ month: "long", year: "numeric" }).format(_utc(m + "-01"));             // « décembre 2026 »
const maj = s => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- Paiements d'un rendez-vous ----------
// encaissé = ce qui a été reçu ; reste = ce qui manque ; etat = payé / en attente / à venir / annulé
function paiement(r, maintenant = Date.now()) {
  const prix = +r.prix || 0, acompte = +r.acompte || 0;
  const recuAcompte = acompte > 0 && r.acompte_recu ? acompte : 0;
  const recuSolde = r.solde_recu ? prix - acompte : 0;
  const encaisse = recuAcompte + recuSolde;
  const reste = Math.max(0, prix - encaisse);
  let etat, attente = 0, aVenir = 0;
  if (r.statut === "annule") etat = "annule";
  else {
    if (acompte > 0 && !r.acompte_recu) attente += acompte;               // acompte demandé, pas encore reçu
    const solde = r.solde_recu ? 0 : prix - acompte;
    if (r.statut === "fait" || new Date(r.fin) < maintenant) attente += solde; else aVenir += solde;
    etat = reste <= 0 ? "paye" : attente > 0 ? "attente" : "avenir";
  }
  return { prix, acompte, encaisse, reste, etat, attente, aVenir };
}
const ETATS = { paye: "Payé", attente: "En attente", avenir: "À venir", annule: "Annulé", demande: "À valider" };

// ---------- Fidélité : niveau d'une cliente d'après ses poses honorées ----------
function fideliteDe(clienteId, rdv, niveaux) {
  const poses = rdv.filter(r => r.cliente_id === clienteId && r.statut === "fait").length;
  const tri = [...(niveaux || [])].sort((a, b) => a.poses_min - b.poses_min);
  const atteint = tri.filter(n => poses >= n.poses_min).pop() || null;
  const prochain = tri.find(n => n.poses_min > poses) || null;
  return { poses, niveau: atteint, prochain };
}

// ---------- Mapping de l'œil : dessin du schéma (zones du coin interne au coin externe) ----------
const MAPPING_DEFAUT = [8, 9, 10, 11, 12].map(l => ({ l, c: "C" }));
function dessinOeil(zones, { petit = false } = {}) {
  zones = zones && zones.length ? zones : MAPPING_DEFAUT;
  const W = 320, n = zones.length, x0 = 36, x1 = W - 36, yOeil = 96;
  const xs = zones.map((_, i) => n === 1 ? W / 2 : x0 + 14 + i * ((x1 - x0 - 28) / (n - 1)));
  // Hauteur de la paupière à l'abscisse x (arc entre les deux coins)
  const haut = x => yOeil - 34 * Math.sin(Math.PI * (x - x0 + 6) / (x1 - x0 + 12));
  const cils = zones.map((z, i) => {
    const x = xs[i], y = haut(x), lg = 14 + Math.max(0, Math.min(16, (+z.l || 0) - 6)) * 2.4;
    const penche = (i - (n - 1) / 2) * 3;
    const courbe = z.c === "D" ? -10 : z.c === "CC" ? -7 : -4;
    return `<path d="M${x.toFixed(1)} ${y.toFixed(1)} q ${(penche / 2).toFixed(1)} ${(-lg / 2).toFixed(1)} ${(penche + courbe * (penche >= 0 ? -1 : 1) * 0.2).toFixed(1)} ${(-lg).toFixed(1)}" stroke="#4a2e1f" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      <line x1="${x.toFixed(1)}" y1="${(y + 4).toFixed(1)}" x2="${x.toFixed(1)}" y2="${yOeil + 18}" stroke="#c9b394" stroke-dasharray="3 3"/>
      <text x="${x.toFixed(1)}" y="${(y - lg - 6).toFixed(1)}" text-anchor="middle" font-size="12" fill="#6b4a36">${esc(z.l)}${petit ? "" : " mm"}</text>
      <text x="${x.toFixed(1)}" y="${yOeil + 34}" text-anchor="middle" font-size="12" font-weight="700" fill="#7a4a2f">${esc(z.c)}</text>`;
  }).join("");
  return `<svg viewBox="0 0 ${W} 140" role="img" aria-label="Schéma de la pose : ${zones.map(z => z.l + " mm " + z.c).join(", ")}" style="width:100%;height:auto;display:block">
    <path d="M${x0} ${yOeil} Q ${W / 2} ${yOeil - 68} ${x1} ${yOeil} Q ${W / 2} ${yOeil + 28} ${x0} ${yOeil} Z" fill="none" stroke="#7a4a2f" stroke-width="1.6"/>
    <circle cx="${W / 2}" cy="${yOeil - 8}" r="15" fill="none" stroke="#7a4a2f" stroke-width="1.6"/><circle cx="${W / 2}" cy="${yOeil - 8}" r="7" fill="#7a4a2f"/>
    ${cils}</svg>`;
}

// ---------- Créneaux libres (même règle que la fonction SQL creneaux, pour le mode démo) ----------
function calculerCreneaux(db, prestationId, du, au) {
  const r = db.reglages, d = db.prestations.find(p => String(p.id) === String(prestationId) && p.actif);
  if (!d) return [];
  const auj = aujourdhui();
  if (du < auj) du = auj;
  const limite = [ajouterJours(du, 31), ajouterJours(auj, r.horizon_jours), au].sort()[0];
  const dur = d.duree_min * 60000, pause = r.battement_minutes * 60000, pas = r.pas_minutes * 60000;
  const tot = Date.now() + r.delai_min_heures * 3600000;
  const out = new Set();
  const plages = [];
  for (let j = du; j <= limite; j = ajouterJours(j, 1)) {
    for (const h of db.horaires.filter(h => h.jour === jourSemaine(j))) plages.push([dateParis(j, h.debut.slice(0, 5)).getTime(), dateParis(j, h.fin.slice(0, 5)).getTime()]);
  }
  // Créneaux ouverts en plus depuis l'agenda
  (db.ouvertures || []).filter(o => ymd(o.debut) >= du && ymd(o.debut) <= limite).forEach(o => plages.push([+new Date(o.debut), +new Date(o.fin)]));
  {
    for (const [debutPlage, fin] of plages) {
      for (let s = debutPlage; s + dur <= fin; s += pas) {
        const e = s + dur;
        if (s < tot) continue;
        if (db.fermetures.some(f => new Date(f.debut) < e && new Date(f.fin) > s)) continue;
        if (db.rdv.some(x => x.statut !== "annule" && new Date(x.debut) - pause < e && +new Date(x.fin) + pause > s)) continue;
        out.add(new Date(s).toISOString());
      }
    }
  }
  return [...out].sort();
}

// ---------- Accès aux données ----------
const API = DEMO_MODE ? apiDemo() : apiSupabase();

function apiSupabase() {
  const URL_ = CFG.supabaseUrl.replace(/\/$/, ""), CLE = CFG.supabaseKey;
  const CLE_SESSION = "tah-session";
  let session = null;
  try { session = JSON.parse(localStorage.getItem(CLE_SESSION) || "null"); } catch (e) {}
  const garder = s => { session = s; try { s ? localStorage.setItem(CLE_SESSION, JSON.stringify(s)) : localStorage.removeItem(CLE_SESSION); } catch (e) {} };

  async function appel(chemin, { methode = "GET", corps, entetes = {}, jeton } = {}) {
    const stop = new AbortController(), minuteur = setTimeout(() => stop.abort(), 20000);
    try {
      const r = await fetch(URL_ + chemin, {
        method: methode, cache: "no-store", signal: stop.signal,
        headers: { apikey: CLE, "Content-Type": "application/json", ...(jeton ? { Authorization: "Bearer " + jeton } : {}), ...entetes },
        body: corps === undefined ? undefined : JSON.stringify(corps)
      });
      const texte = await r.text();
      let json = null; try { json = texte ? JSON.parse(texte) : null; } catch (e) {}
      if (!r.ok) {
        const msg = (json && (json.message || json.msg || json.error_description || json.error)) || ("Erreur " + r.status);
        const err = new Error(msg); err.status = r.status; throw err;
      }
      return { json, r };
    } catch (e) {
      if (e.name === "AbortError") throw new Error("Le réseau ne répond pas. Réessayez dans un instant.");
      if (e instanceof TypeError) throw new Error("Pas de connexion internet.");
      throw e;
    } finally { clearTimeout(minuteur); }
  }

  async function jeton() {
    if (!session) throw new Error("Session expirée : reconnecte-toi.");
    if (Date.now() / 1000 > session.expires_at - 60) {
      try {
        const { json } = await appel("/auth/v1/token?grant_type=refresh_token", { methode: "POST", corps: { refresh_token: session.refresh_token } });
        garder({ ...json, email: session.email, expires_at: json.expires_at || Math.floor(Date.now() / 1000) + json.expires_in });
      } catch (e) { if (e.status) garder(null); throw new Error("Session expirée : reconnecte-toi."); }
    }
    return session.access_token;
  }
  const rest = async (chemin, opts = {}) => (await appel("/rest/v1/" + chemin, { ...opts, jeton: await jeton() })).json;

  async function tout(table, ordre) {   // toutes les lignes, 1000 par 1000
    const lignes = [];
    for (let i = 0; ; i += 1000) {
      const page = await rest(`${table}?select=*&order=${ordre}`, { entetes: { Range: `${i}-${i + 999}` } });
      lignes.push(...page);
      if (page.length < 1000) return lignes;
    }
  }

  return {
    demo: false,
    // Page de réservation (sans compte)
    catalogue: async () => (await appel("/rest/v1/rpc/catalogue", { methode: "POST", corps: {} })).json,
    creneaux: async (prestationId, du, au) =>
      ((await appel("/rest/v1/rpc/creneaux", { methode: "POST", corps: { p_prestation: prestationId, p_du: du, p_au: au } })).json || []).map(x => new Date(x.creneau).toISOString()),
    demanderCode: async email => (await appel("/rest/v1/rpc/demander_code", { methode: "POST", corps: { p_email: email } })).json,
    async reserver(prestationId, debut, c, code) {
      const j = (await appel("/rest/v1/rpc/reserver", { methode: "POST", corps: { p_prestation: prestationId, p_debut: debut, p_prenom: c.prenom, p_nom: c.nom, p_tel: c.tel, p_email: c.email, p_code: code || null } })).json;
      if (j && j.erreur) { const e = new Error(j.erreur); e.code = true; throw e; }
      return j;
    },
    // Espace pro
    connecte: () => !!session,
    email: () => session && session.email,
    async connexion(email, mdp) {
      try {
        const { json } = await appel("/auth/v1/token?grant_type=password", { methode: "POST", corps: { email, password: mdp } });
        garder({ ...json, email, expires_at: json.expires_at || Math.floor(Date.now() / 1000) + json.expires_in });
      } catch (e) {
        throw new Error(e.status === 400 ? "E-mail ou mot de passe incorrect." : e.message);
      }
    },
    async deconnexion() {
      try { await appel("/auth/v1/logout", { methode: "POST", jeton: session && session.access_token }); } catch (e) {}
      garder(null);
    },
    async toutCharger() {
      const [reglages, prestations, horaires, fermetures, clientes, rdv, fidelite, ouvertures, avis] = await Promise.all([
        rest("reglages?select=*"), tout("prestations", "ordre,id"), tout("horaires", "jour,debut"),
        tout("fermetures", "debut"), tout("clientes", "prenom,nom"), tout("rdv", "debut"), tout("fidelite", "poses_min"),
        tout("ouvertures", "debut"), tout("avis", "le.desc,id.desc")
      ]);
      return { reglages: reglages[0] || null, prestations, horaires, fermetures, clientes, rdv, fidelite, ouvertures, avis };
    },
    ajouter: async (table, ligne) => (await rest(table, { methode: "POST", corps: ligne, entetes: { Prefer: "return=representation" } }))[0],
    modifier: async (table, id, modif) => (await rest(`${table}?id=eq.${encodeURIComponent(id)}`, { methode: "PATCH", corps: modif, entetes: { Prefer: "return=representation" } }))[0],
    supprimer: async (table, id) => { await rest(`${table}?id=eq.${encodeURIComponent(id)}`, { methode: "DELETE" }); },
    restaurer: async donnees => (await appel("/rest/v1/rpc/restaurer", { methode: "POST", corps: { p_donnees: donnees }, jeton: await jeton() })).json
  };
}

const CLIENTE_VIDE = { prenom: "", nom: "", tel: "", email: "", notes: "", anniversaire: null, instagram: "", boisson: "", aime: "", allergies: "", allergies_accord: false, photo: "", parrain_id: null };

// Mode démo : tout est gardé sur ce téléphone (localStorage), rien ne part sur internet.
function apiDemo() {
  const CLE = "tah-demo";
  let db = null;
  const charger = () => {
    if (db) return db;
    try { db = JSON.parse(localStorage.getItem(CLE) || "null"); } catch (e) {}
    if (!db || !db.fidelite || !db.avis) { db = window.donneesDemo(); sauver(); }   // anciennes données de démo : on repart de zéro
    return db;
  };
  const sauver = () => { try { localStorage.setItem(CLE, JSON.stringify(db)); } catch (e) {} };
  const copie = x => JSON.parse(JSON.stringify(x));
  const nouvelId = table => ["clientes", "rdv"].includes(table)
    ? (crypto.randomUUID ? crypto.randomUUID() : "id-" + Date.now() + "-" + Math.random().toString(36).slice(2))
    : Math.max(0, ...charger()[table].map(x => +x.id || 0)) + 1;
  const attendre = () => new Promise(ok => setTimeout(ok, 80));
  let connecte = false;
  try { connecte = sessionStorage.getItem("tah-demo-connecte") === "1"; } catch (e) {}

  return {
    demo: true,
    async catalogue() {
      await attendre();
      const d = charger(), r = d.reglages;
      return {
        salon: r.nom_salon, accueil: r.accueil, conseils: r.conseils, annulation: r.regle_annulation, prenom_pro: r.prenom_pro, code_email: true, mentions: r.mentions || "",
        avis: d.avis.filter(a => a.visible).sort((a, b) => (a.le < b.le ? 1 : -1)).slice(0, 20).map(({ prenom, note, texte, le }) => ({ prenom, note, texte, le })),
        prestations: d.prestations.filter(p => p.actif).sort((a, b) => a.ordre - b.ordre || a.id - b.id)
          .map(p => ({ id: p.id, nom: p.nom, description: p.description, prix: p.prix, duree_min: p.duree_min, photo: p.photo || "", acompte: p.acompte ? Math.min(p.acompte_montant, p.prix) : 0 }))
      };
    },
    async creneaux(prestationId, du, au) { await attendre(); return calculerCreneaux(charger(), prestationId, du, au); },
    async demanderCode(email) {
      await attendre();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email || "").trim())) throw new Error("Adresse e-mail invalide.");
      return { envoye: true, demo: "123456" };
    },
    async reserver(prestationId, debut, c, code) {
      await attendre();
      if (String(code || "").trim() !== "123456") { const e = new Error("Code incorrect. Vérifiez l'e-mail reçu."); e.code = true; throw e; }
      const d = charger(), p = d.prestations.find(x => String(x.id) === String(prestationId) && x.actif);
      const tel = String(c.tel || "").replace(/[^0-9+]/g, ""), prenom = String(c.prenom || "").trim(), nom = String(c.nom || "").trim();
      if (!prenom || !nom) throw new Error("Merci d'indiquer votre prénom et votre nom.");
      if (tel.length < 10 || tel.length > 16) throw new Error("Numéro de téléphone invalide.");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(c.email || "").trim())) throw new Error("Adresse e-mail invalide.");
      if (!p) throw new Error("Cette prestation n'est plus proposée.");
      const jour = ymd(debut);
      if (!calculerCreneaux(d, prestationId, jour, jour).includes(new Date(debut).toISOString())) throw new Error("Ce créneau vient d'être pris : choisissez-en un autre.");
      let cl = d.clientes.find(x => x.tel === tel && x.prenom.toLowerCase() === prenom.toLowerCase());
      if (!cl) { cl = { ...CLIENTE_VIDE, id: nouvelId("clientes"), prenom, nom, tel, email: c.email.trim().toLowerCase(), cree_le: new Date().toISOString() }; d.clientes.push(cl); }
      const acompte = p.acompte ? Math.min(p.acompte_montant, p.prix) : 0;
      const r = { id: nouvelId("rdv"), cliente_id: cl.id, prestation_id: p.id, prestation_nom: p.nom, debut: new Date(debut).toISOString(),
        fin: new Date(+new Date(debut) + p.duree_min * 60000).toISOString(), prix: p.prix, acompte, acompte_recu: false, acompte_recu_le: null,
        acompte_mode: "", solde_recu: false, solde_recu_le: null, solde_mode: "", statut: "demande", note: "", mapping: null, diametre: "", source: "en_ligne", cree_le: new Date().toISOString() };
      d.rdv.push(r); sauver();
      return { prestation: r.prestation_nom, debut: r.debut, prix: r.prix, acompte, paiement: acompte ? d.reglages.paiement_acompte : "",
        delai_acompte_heures: d.reglages.delai_acompte_heures, annulation: d.reglages.regle_annulation, prenom_pro: d.reglages.prenom_pro };
    },
    connecte: () => connecte,
    email: () => "demo@exemple.fr",
    async connexion() { connecte = true; try { sessionStorage.setItem("tah-demo-connecte", "1"); } catch (e) {} },
    async deconnexion() { connecte = false; try { sessionStorage.removeItem("tah-demo-connecte"); } catch (e) {} },
    async toutCharger() { await attendre(); return copie(charger()); },
    async ajouter(table, ligne) {
      const d = charger(), x = { ...copie(ligne), id: nouvelId(table) };
      if (table === "clientes") Object.assign(x, { ...CLIENTE_VIDE, ...x, cree_le: new Date().toISOString() });
      if (table === "rdv") Object.assign(x, { cree_le: new Date().toISOString(), source: "pro" }, copie(ligne), { id: x.id });
      d[table].push(x); sauver(); return copie(x);
    },
    async modifier(table, id, modif) {
      const d = charger();
      if (table === "reglages") { Object.assign(d.reglages, modif); sauver(); return copie(d.reglages); }
      const x = d[table].find(y => String(y.id) === String(id));
      Object.assign(x, copie(modif)); sauver(); return copie(x);
    },
    async supprimer(table, id) {
      const d = charger();
      d[table] = d[table].filter(y => String(y.id) !== String(id));
      if (table === "clientes") { d.rdv.forEach(r => { if (r.cliente_id === id) r.cliente_id = null; }); d.clientes.forEach(c => { if (c.parrain_id === id) c.parrain_id = null; }); }
      if (table === "prestations") d.rdv.forEach(r => { if (String(r.prestation_id) === String(id)) r.prestation_id = null; });
      sauver();
    },
    async restaurer(donnees) {   // comme la base : remet ce qui manque, n'écrase rien
      const d = charger(), bilan = {};
      for (const t of ["prestations", "horaires", "fermetures", "ouvertures", "fidelite", "avis", "clientes", "rdv"]) {
        if (!Array.isArray(donnees[t])) continue;
        const ids = new Set(d[t].map(x => String(x.id))), manquants = donnees[t].filter(x => !ids.has(String(x.id)));
        d[t].push(...copie(manquants)); bilan[t] = manquants.length;
      }
      // Recoller les liens coupés quand une cliente ou une prestation avait été supprimée
      const existe = (t, id) => id != null && d[t].some(x => String(x.id) === String(id));
      (donnees.rdv || []).forEach(x => {
        const r = d.rdv.find(y => String(y.id) === String(x.id)); if (!r) return;
        if (r.cliente_id == null && existe("clientes", x.cliente_id)) r.cliente_id = x.cliente_id;
        if (r.prestation_id == null && existe("prestations", x.prestation_id)) r.prestation_id = x.prestation_id;
      });
      (donnees.clientes || []).forEach(x => {
        const c = d.clientes.find(y => String(y.id) === String(x.id));
        if (c && c.parrain_id == null && existe("clientes", x.parrain_id)) c.parrain_id = x.parrain_id;
      });
      sauver(); return bilan;
    },
    reinitialiser() { db = null; try { localStorage.removeItem(CLE); } catch (e) {} }
  };
}

// ---------- Étoiles des avis ----------
const etoiles = n => `<span class="etoiles" role="img" aria-label="${n} sur 5">${"★".repeat(n)}<span>${"★".repeat(5 - n)}</span></span>`;

// ---------- Photos : réduites et compressées sur le téléphone avant l'envoi ----------
function reduireImage(fichier, largeur, hauteur) {
  return new Promise((ok, ko) => {
    const img = new Image(), url = URL.createObjectURL(fichier);
    img.onload = () => {
      // Recadrage au centre au format voulu, puis réduction
      const ratio = largeur / hauteur;
      let sw = img.width, sh = img.width / ratio;
      if (sh > img.height) { sh = img.height; sw = sh * ratio; }
      const k = Math.min(1, largeur / sw);
      const cv = document.createElement("canvas");
      cv.width = Math.round(sw * k); cv.height = Math.round(sh * k);
      cv.getContext("2d").drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url); ok(cv.toDataURL("image/jpeg", 0.78));
    };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error("Image illisible")); };
    img.src = url;
  });
}

// ---------- Dessins (icônes) ----------
const fleur = (couleur, coeur) => `<svg viewBox="0 0 24 24" fill="${couleur}" aria-hidden="true"><g transform="translate(12 12)">${[0, 72, 144, 216, 288].map(a => `<ellipse cx="0" cy="-5.6" rx="3.7" ry="5.3" transform="rotate(${a})"/>`).join("")}${coeur ? `<circle r="1.7" fill="${coeur}"/>` : ""}</g></svg>`;
const ICONES = {
  retour: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  suivant: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  coche: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  accueil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z"/></svg>',
  chiffres: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 20v-7M12 20V5M18 20v-10"/></svg>',
  tel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5.5a2 2 0 0 1 2-2z"/></svg>',
  agenda: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  euro: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M17.5 6.5A7 7 0 1 0 17.5 17.5M4 10.5h9M4 13.5h9"/></svg>',
  clientes: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c.8-4 3.8-6 7.5-6s6.7 2 7.5 6"/></svg>',
  reglages: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
  lieu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>'
};
const marque = `<span class="marque"><span class="rond">TAH</span><span class="marque-nom">BEAUTY ROOM</span></span>`;
