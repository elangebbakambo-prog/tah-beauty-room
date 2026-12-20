// Page de réservation des clientes : accueil → prestation → créneau → coordonnées → confirmation.
// Les données viennent de Supabase (fonctions catalogue, creneaux, reserver : voir supabase/schema.sql),
// ou du mode démo tant que Supabase n'est pas branché.

const app = document.getElementById("app");
const S = {
  etape: 0,           // 0 accueil, 1 prestation, 2 créneau, 3 coordonnées, 4 code reçu par e-mail, 5 demande envoyée
  cat: null,          // ce que renvoie catalogue()
  presta: null,       // prestation choisie
  semaine: lundiDe(aujourdhui()),
  creneaux: null,     // créneaux libres de la semaine affichée (null = en cours de chargement)
  jour: null, creneau: null,
  coord: { prenom: "", nom: "", tel: "", email: "" },
  resultat: null, lu: false, code: "", codeDemo: "", erreur: "", envoi: false
};

async function demarrer() {
  try { S.cat = await API.catalogue(); }
  catch (e) { S.erreur = e.message; }
  dessiner();
}

// ---------- Les créneaux d'une semaine ----------
async function chargerSemaine() {
  S.creneaux = null; S.creneau = null; dessiner();
  const fin = ajouterJours(S.semaine, 6), semaine = S.semaine;
  let liste = [];
  try { liste = await API.creneaux(S.presta.id, S.semaine, fin); S.erreur = ""; }
  catch (e) { S.erreur = e.message; }
  if (semaine !== S.semaine) return;      // on a changé de semaine entre-temps
  S.creneaux = liste;
  const jours = [...new Set(liste.map(ymd))];
  if (!jours.includes(S.jour)) S.jour = jours[0] || null;
  dessiner();
}

// ---------- Affichage ----------
function entete() {
  const retour = !S.mentions && S.etape > 0 && S.etape < 5;
  return `<header class="entete">
    ${retour ? `<button class="icone" data-a="retour" aria-label="Retour">${ICONES.retour}</button>` : `<span class="etape"></span>`}
    ${marque}
    <span class="etape">${retour ? Math.min(S.etape, 3) + "/3" : ""}</span>
  </header>`;
}

function accueil() {
  const c = S.cat;
  const conseils = (c.conseils || "").split("\n").map(s => s.trim()).filter(Boolean);
  return `<div class="pile centre">
    <div class="logo">${fleur("#e0483b", "#8a1d1d")}<b>TAH</b><span>BEAUTY ROOM</span></div>
    <div class="script">bienvenue chez moi</div>
    <h1>Extensions &amp; rehaussement de cils</h1>
    <p class="doux texte-pre">${esc(c.accueil)}</p>
    <button class="btn large" data-a="commencer">Réserver un rendez-vous</button>
    ${avisBloc(c.avis || [])}
    ${conseils.length ? `<div class="carte pile" style="text-align:left">
      <h3>Avant votre rendez-vous</h3>
      ${conseils.map(t => `<div class="conseil">${fleur("#7a4a2f")}<span>${esc(t)}</span></div>`).join("")}
    </div>` : ""}
  </div>`;
}

// Encadré « Avis clients » : moyenne + les derniers avis
function avisBloc(avis) {
  if (!avis.length) return "";
  const moyenne = avis.reduce((t, a) => t + a.note, 0) / avis.length;
  const montres = S.tousAvis ? avis : avis.slice(0, 3);
  return `<div class="carte pile" style="text-align:left">
    <div class="entre"><h3>Avis clients</h3><span>${etoiles(Math.round(moyenne))} <span class="doux petit">${moyenne.toFixed(1).replace(".", ",")} · ${avis.length} avis</span></span></div>
    ${montres.map(a => `<div class="avis">${etoiles(a.note)}<p>${esc(a.texte)}</p><span class="doux petit">${esc(a.prenom)}</span></div>`).join("")}
    ${avis.length > 3 && !S.tousAvis ? `<button class="lien" data-a="tous-avis" style="align-self:flex-start">Voir les ${avis.length} avis</button>` : ""}
  </div>`;
}

const acompteTexte = p => (p.acompte > 0 ? "acompte " + euros(p.acompte) : "sans acompte");

function prestations() {
  const liste = S.cat.prestations;
  return `<div class="pile">
    <div class="script">choisissez</div>
    <h1>Votre prestation</h1>
    ${liste.length ? liste.map(p => `
      <button class="choix ${S.presta && S.presta.id === p.id ? "actif" : ""} ${p.photo ? "avec-photo" : ""}" data-a="presta" data-id="${esc(p.id)}">
        ${p.photo ? `<img src="${esc(p.photo)}" alt="" class="photo-presta">` : ""}
        <span><strong>${esc(p.nom)}</strong>
          <span class="doux">${duree(p.duree_min)} · ${acompteTexte(p)}</span>
          ${p.description ? `<span class="doux petit" style="display:block;margin-top:4px">${esc(p.description)}</span>` : ""}</span>
        <span class="prix">${euros(p.prix)}</span>
      </button>`).join("") : `<p class="vide">Aucune prestation n'est proposée en ligne pour le moment.</p>`}
  </div>`;
}

function creneaux() {
  const jours = Array.from({ length: 7 }, (_, i) => ajouterJours(S.semaine, i));
  const libres = S.creneaux || [];
  const duJour = libres.filter(c => ymd(c) === S.jour);
  const premiereSemaine = S.semaine <= lundiDe(aujourdhui());
  return `<div class="pile">
    <div class="script">quand venir ?</div>
    <h1>Choisir un créneau</h1>
    <p class="doux">${esc(S.presta.nom)} · ${duree(S.presta.duree_min)}</p>
    <div class="nav-date">
      <button class="icone" data-a="semaine" data-n="-7" aria-label="Semaine précédente" ${premiereSemaine ? "disabled" : ""}>${ICONES.retour}</button>
      <strong>${numJour(jours[0])} – ${jourLong(jours[6]).replace(/^\S+ /, "")}</strong>
      <button class="icone" data-a="semaine" data-n="7" aria-label="Semaine suivante">${ICONES.suivant}</button>
    </div>
    <div class="jours">${jours.map(j => {
      const n = libres.filter(c => ymd(c) === j).length;
      return `<button class="jour ${j === S.jour ? "actif" : ""}" data-a="jour" data-j="${j}" ${n ? "" : "disabled"} aria-label="${jourLong(j)}${n ? "" : " : complet ou fermé"}">
        <small>${jourCourt(j)}</small><b>${numJour(j)}</b></button>`;
    }).join("")}</div>
    ${S.creneaux === null ? `<p class="vide">Recherche des créneaux…</p>`
      : !libres.length ? `<p class="vide">Plus de créneau libre cette semaine.<br><button class="lien" data-a="semaine" data-n="7">Voir la semaine suivante</button></p>`
      : !S.jour ? "" : `<div class="etiquette">${maj(jourLong(S.jour))}</div>
         <div class="heures">${duJour.map(c => `<button class="heure ${c === S.creneau ? "actif" : ""}" data-a="heure" data-c="${c}">${heure(c)}</button>`).join("")}</div>`}
    <button class="btn large" data-a="vers-coord" ${S.creneau ? "" : "disabled"}>Continuer</button>
  </div>`;
}

function coordonnees() {
  const p = S.presta, c = S.coord;
  const champ = (nom, label, type, auto, ph) => `<label class="champ">${label}
    <input name="${nom}" type="${type}" autocomplete="${auto}" placeholder="${ph}" value="${esc(c[nom])}" required></label>`;
  return `<form class="pile" data-f="reserver" novalidate>
    <div class="script">presque fini</div>
    <h1>Vos coordonnées</h1>
    <div class="carte doux">${esc(p.nom)} · ${jourLong(ymd(S.creneau))} à ${heure(S.creneau)}<br>
      <strong>${euros(p.prix)}</strong> · ${acompteTexte(p)}</div>
    ${champ("prenom", "Prénom", "text", "given-name", "Camille")}
    ${champ("nom", "Nom", "text", "family-name", "Durand")}
    ${champ("tel", "Téléphone", "tel", "tel", "06 12 34 56 78")}
    ${champ("email", "E-mail", "email", "email", "camille@exemple.fr")}
    ${S.cat.conseils ? `<label class="case"><input type="checkbox" name="lu" required ${S.lu ? "checked" : ""}>
      <span>J'ai lu les conseils avant rendez-vous${S.cat.annulation ? " et les conditions d'annulation" : ""}.</span></label>` : ""}
    ${S.cat.annulation ? `<p class="doux petit">${esc(S.cat.annulation)}</p>` : ""}
    ${S.erreur ? `<div class="err" role="alert">${esc(S.erreur)}</div>` : ""}
    <button class="btn large" type="submit" ${S.envoi ? "disabled" : ""}>${S.envoi ? "Envoi…" : S.cat.code_email ? "Recevoir mon code" : "Envoyer ma demande"}</button>
    <p class="doux petit">Vos coordonnées servent uniquement à gérer vos rendez-vous. Elles ne sont jamais transmises à personne.
      Pour les consulter ou les faire supprimer, il suffit de me le demander. <button type="button" class="lien petit" data-a="mentions" style="padding:0">En savoir plus</button></p>
  </form>`;
}

function codeEmail() {
  return `<form class="pile" data-f="code" novalidate>
    <div class="script">dernière étape</div>
    <h1>Votre code</h1>
    <p>Un code à 6 chiffres vient d'être envoyé à <strong>${esc(S.coord.email)}</strong>. Il est valable 15 minutes.</p>
    ${S.codeDemo ? `<div class="ok">Mode démo : le code est ${esc(S.codeDemo)}</div>` : ""}
    <label class="champ">Code reçu par e-mail
      <input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="123456" value="${esc(S.code)}" style="font-size:24px;letter-spacing:6px;text-align:center"></label>
    ${S.erreur ? `<div class="err" role="alert">${esc(S.erreur)}</div>` : ""}
    <button class="btn large" type="submit" ${S.envoi ? "disabled" : ""}>${S.envoi ? "Envoi…" : "Envoyer ma demande"}</button>
    <p class="doux petit centre">Rien reçu ? Regardez dans les courriers indésirables, ou <button type="button" class="lien" data-a="renvoyer">renvoyez le code</button>.</p>
  </form>`;
}

function confirmation() {
  const r = S.resultat, reste = (+r.prix) - (+r.acompte);
  return `<div class="pile centre">
    <div class="logo" style="width:64px;height:64px;background:var(--brun);color:var(--carte);border:none"><span style="position:static;width:30px;height:30px">${ICONES.coche}</span></div>
    <div class="script">merci !</div>
    <h1>Demande envoyée</h1>
    <p class="doux">${r.prenom_pro ? esc(r.prenom_pro) + " vous confirme" : "Je vous confirme"} votre rendez-vous par e-mail très vite.</p>
    <p>${esc(r.prestation)}<br><strong>${maj(jourLong(ymd(r.debut)))} à ${heure(r.debut)}</strong></p>
    ${+r.acompte > 0 ? `<div class="carte fonce pile" style="text-align:left">
        <div class="etiquette">Acompte à verser</div>
        <div class="gros">${euros(r.acompte)}</div>
        <p class="texte-pre" style="font-size:14px">${esc(r.paiement || "Je vous indique comment le régler par message.")}</p>
        <p style="font-size:13px">À verser sous ${r.delai_acompte_heures} h une fois votre rendez-vous confirmé.
          Reste à payer le jour du rendez-vous : <strong>${euros(reste)}</strong>.</p>
      </div>`
      : `<div class="carte" style="text-align:left">Pas d'acompte pour cette prestation. Règlement sur place : <strong>${euros(r.prix)}</strong>.</div>`}
    ${r.annulation ? `<p class="doux petit">${esc(r.annulation)}</p>` : ""}
    <div class="carte conseil" style="text-align:left;font-size:14px"><span style="width:20px;color:var(--brun)">${ICONES.lieu}</span>
      <span>L'adresse et les infos d'accès vous seront envoyées avec la confirmation.</span></div>
    <button class="btn clair large" data-a="agenda">Ajouter à mon agenda</button>
    <button class="lien" data-a="accueil">Retour à l'accueil</button>
  </div>`;
}

function mentions() {
  const c = S.cat;
  return `<div class="pile">
    <h1>Mentions légales &amp; vos données</h1>
    ${c.mentions ? `<div class="carte texte-pre">${esc(c.mentions)}</div>` : ""}
    <div class="carte pile" style="gap:8px;font-size:14px">
      <h3>Vos données personnelles</h3>
      <p><strong>Ce qui est collecté :</strong> prénom, nom, téléphone, e-mail et vos rendez-vous. Le jour du rendez-vous, des informations utiles à la prestation peuvent être notées (préférences, et, seulement avec votre accord, d'éventuelles allergies).</p>
      <p><strong>Pourquoi :</strong> uniquement pour gérer vos rendez-vous et vous offrir un suivi personnalisé. Elles ne sont jamais vendues ni transmises à des tiers.</p>
      <p><strong>Où :</strong> chez Supabase, dans un centre de données situé dans l'Union européenne. Le site est hébergé par GitHub Pages. Les e-mails passent par Brevo (France).</p>
      <p><strong>Combien de temps :</strong> tant que vous êtes cliente, puis 3 ans après votre dernier rendez-vous au plus.</p>
      <p><strong>Vos droits :</strong> vous pouvez consulter, corriger ou faire supprimer vos données à tout moment, sur simple demande par message. Vous pouvez aussi saisir la CNIL (cnil.fr).</p>
    </div>
    <button class="btn clair large" data-a="fermer-mentions">Retour</button>
  </div>`;
}

function dessiner() {
  if (!S.cat) {
    app.innerHTML = entete() + (S.erreur
      ? `<div class="pile"><div class="err">La page n'a pas pu se charger : ${esc(S.erreur)}</div><button class="btn large" data-a="recharger">Réessayer</button></div>`
      : `<p class="vide">Chargement…</p>`);
    return;
  }
  const corps = S.mentions ? mentions() : [accueil, prestations, creneaux, coordonnees, codeEmail, confirmation][S.etape]();
  const pied = `<footer class="pied"><button class="lien" data-a="mentions">Mentions légales &amp; vos données</button></footer>`;
  app.innerHTML = (DEMO_MODE ? `<div class="demo">Mode démo : les réservations restent sur ce téléphone</div>` : "") + entete() + corps + (S.mentions ? "" : pied);
}
const aller = etape => { S.etape = etape; S.erreur = ""; dessiner(); window.scrollTo(0, 0); };

// ---------- Fichier agenda (.ics) ----------
function telechargerAgenda() {
  const r = S.resultat, d = x => new Date(x).toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const fin = new Date(+new Date(r.debut) + S.presta.duree_min * 60000);
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//TAH Beauty Room//FR", "BEGIN:VEVENT",
    "UID:" + d(r.debut) + "-" + Math.random().toString(36).slice(2) + "@tah", "DTSTAMP:" + d(new Date()),
    "DTSTART:" + d(r.debut), "DTEND:" + d(fin), "SUMMARY:" + ("TAH Beauty Room · " + r.prestation).replace(/[,;]/g, " "),
    "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  a.download = "rdv-tah-beauty-room.ics";
  document.body.appendChild(a); a.click(); a.remove();
}

// ---------- Actions ----------
app.addEventListener("click", e => {
  const b = e.target.closest("[data-a]");
  if (!b || b.disabled) return;
  const a = b.dataset.a;
  if (a === "recharger") { S.erreur = ""; dessiner(); demarrer(); }
  else if (a === "commencer") aller(1);
  else if (a === "retour") aller(S.etape - 1);
  else if (a === "accueil") { S.presta = null; S.creneau = null; S.resultat = null; S.code = ""; aller(0); }
  else if (a === "presta") {
    S.presta = S.cat.prestations.find(p => String(p.id) === b.dataset.id);
    S.semaine = lundiDe(aujourdhui()); S.jour = null; S.creneaux = null; S.creneau = null;
    aller(2); chargerSemaine();
  }
  else if (a === "semaine") { S.semaine = ajouterJours(S.semaine, +b.dataset.n); S.jour = null; chargerSemaine(); }
  else if (a === "jour") { S.jour = b.dataset.j; S.creneau = null; dessiner(); }
  else if (a === "heure") { S.creneau = b.dataset.c; dessiner(); }
  else if (a === "vers-coord") aller(3);
  else if (a === "agenda") telechargerAgenda();
  else if (a === "renvoyer") envoyerCode();
  else if (a === "tous-avis") { S.tousAvis = true; dessiner(); }
  else if (a === "mentions") { S.mentions = true; dessiner(); window.scrollTo(0, 0); }
  else if (a === "fermer-mentions") { S.mentions = false; dessiner(); }
});

app.addEventListener("input", e => {
  if (e.target.name === "lu") S.lu = e.target.checked;
  else if (e.target.name === "code") S.code = e.target.value.replace(/\D/g, "");
  else if (e.target.name in S.coord) S.coord[e.target.name] = e.target.value;
});

async function envoyerCode() {
  S.envoi = true; S.erreur = ""; dessiner();
  try {
    const r = await API.demanderCode(S.coord.email.trim());
    S.envoi = false;
    if (r && r.envoye === false) return envoyerDemande("");   // e-mails pas configurés : pas de code
    S.codeDemo = (r && r.demo) || ""; S.code = "";
    aller(4);
  } catch (err) { S.envoi = false; S.erreur = err.message; dessiner(); }
}

async function envoyerDemande(code) {
  S.envoi = true; S.erreur = ""; dessiner();
  try {
    S.resultat = await API.reserver(S.presta.id, S.creneau, S.coord, code);
    S.envoi = false; aller(5);
  } catch (err) {
    S.envoi = false; S.erreur = err.message;
    if (!err.code && S.etape === 4 && /créneau/.test(err.message)) { S.creneau = null; aller(2); S.erreur = err.message; chargerSemaine(); return; }
    dessiner();
  }
}

app.addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target;
  if (S.envoi) return;
  if (f.dataset.f === "code") {
    if (!/^\d{6}$/.test(S.code)) { S.erreur = "Le code fait 6 chiffres."; return dessiner(); }
    return envoyerDemande(S.code);
  }
  if (f.dataset.f !== "reserver") return;
  const c = S.coord;
  if (!c.prenom.trim() || !c.nom.trim()) S.erreur = "Merci d'indiquer votre prénom et votre nom.";
  else if (c.tel.replace(/[^0-9+]/g, "").length < 10) S.erreur = "Merci d'indiquer un numéro de téléphone valide.";
  else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.email.trim())) S.erreur = "Merci d'indiquer une adresse e-mail valide.";
  else if (f.lu && !f.lu.checked) S.erreur = "Merci de confirmer que vous avez lu les conseils.";
  else S.erreur = "";
  if (S.erreur) return dessiner();
  if (S.cat.code_email) envoyerCode(); else envoyerDemande("");
});

demarrer();
