// Espace pro : agenda, fiche rendez-vous, suivi des encaissements, clientes, réglages.
// Protégé par un compte Supabase (e-mail + mot de passe) ; seules les personnes inscrites
// dans la table « pros » voient les données (voir supabase/schema.sql).

const app = document.getElementById("app");
const feuilleEl = document.createElement("div");
feuilleEl.className = "feuille"; feuilleEl.hidden = true;
document.body.appendChild(feuilleEl);

const P = {
  data: null, erreur: "", chargement: false,
  onglet: "accueil", vue: "jour", jour: aujourdhui(), periode: "semaine", refChiffres: aujourdhui(), mapEdit: null,
  feuille: null,        // écran ouvert par-dessus : { type: "rdv" | "form-rdv" | "cliente" | "form-cliente" | "form-presta", ... }
  recherche: "", armer: null, forcer: null
};
const MODES = ["", "Espèces", "CB", "Virement", "Wero", "Lydia", "PayPal", "Autre"];
const JOURS = ["", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

// ---------- Données ----------
async function charger() {
  P.chargement = true; P.erreur = ""; dessiner();
  try { P.data = await API.toutCharger(); }
  catch (e) { P.erreur = e.message; if (/reconnecte/.test(e.message)) P.data = null; }
  P.chargement = false; dessiner();
}
const cliente = id => (P.data.clientes.find(c => c.id === id) || null);
const nomDe = c => (c ? `${c.prenom} ${c.nom}`.trim() : "Cliente supprimée");
const rdvDe = id => P.data.rdv.find(r => r.id === id);
const trier = l => l.sort((a, b) => (a.debut < b.debut ? -1 : 1));
function remplacer(table, ligne) {
  const l = P.data[table], i = l.findIndex(x => String(x.id) === String(ligne.id));
  if (i >= 0) l[i] = ligne; else l.push(ligne);
}
async function modifierRdv(id, modif, message) {
  try { remplacer("rdv", await API.modifier("rdv", id, modif)); if (message) toast(message); }
  catch (e) { toast("Pas enregistré : " + e.message); }
  dessiner();
}

// ---------- Petits outils ----------
let minuteurToast;
function toast(texte) {
  let el = document.querySelector(".message");
  if (!el) { el = document.createElement("div"); el.className = "message"; el.setAttribute("role", "status"); document.body.appendChild(el); }
  el.textContent = texte; el.hidden = false;
  clearTimeout(minuteurToast); minuteurToast = setTimeout(() => { el.hidden = true; }, 3000);
}
// Bouton à confirmer d'un 2e appui (pas de fenêtre « OK / Annuler »)
const armé = cle => P.armer === cle;
function armer(cle) { P.armer = cle; dessiner(); setTimeout(() => { if (P.armer === cle) { P.armer = null; dessiner(); } }, 4000); }
const pastille = etat => `<span class="pastille ${etat}">${ETATS[etat]}</span>`;
const options = (liste, val) => liste.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(val ?? "") ? "selected" : ""}>${esc(t)}</option>`).join("");
const telInter = t => { const d = String(t || "").replace(/[^0-9+]/g, ""); return d.startsWith("+") ? d.slice(1) : d.startsWith("00") ? d.slice(2) : d.startsWith("0") ? "33" + d.slice(1) : d; };
const smsLien = (tel, texte) => `sms:${String(tel).replace(/\s/g, "")}${/iPhone|iPad|iPod/.test(navigator.userAgent) ? "&" : "?"}body=${encodeURIComponent(texte)}`;
const waLien = (tel, texte) => `https://wa.me/${telInter(tel)}?text=${encodeURIComponent(texte)}`;
const entete = (titre, droite = "") => `<header class="entete">${titre}${droite || '<span class="etape"></span>'}</header>`;
const fermer = `<button class="icone" data-a="fermer" aria-label="Retour">${ICONES.retour}</button>`;

// ---------- Connexion ----------
function ecranConnexion() {
  return `<div class="pile">
    <div class="logo">${fleur("#e0483b", "#8a1d1d")}<b>TAH</b><span>BEAUTY ROOM</span></div>
    <div class="script centre">espace pro</div>
    <form class="pile" data-f="connexion">
      ${DEMO_MODE ? `<div class="ok">Mode démo : tape n'importe quel e-mail et mot de passe.</div>` : ""}
      <label class="champ">E-mail<input name="email" type="email" autocomplete="username" required></label>
      <label class="champ">Mot de passe<input name="mdp" type="password" autocomplete="current-password" required></label>
      <div class="zone-err"></div>
      <button class="btn large" type="submit">Se connecter</button>
    </form>
  </div>`;
}

// ---------- Agenda ----------
function carteRdv(r, avecJour = false) {
  const p = paiement(r);
  return `<button class="rdv ${r.statut === "annule" ? "annule" : ""}" data-a="ouvrir-rdv" data-id="${esc(r.id)}">
    <span class="h">${heure(r.debut)}<small>${duree(Math.round((new Date(r.fin) - new Date(r.debut)) / 60000))}</small></span>
    <span><span class="qui">${esc(nomDe(cliente(r.cliente_id)))}</span><br>
      <span class="doux">${avecJour ? maj(jourLong(ymd(r.debut))) + " · " : ""}${esc(r.prestation_nom)} · ${euros(r.prix)}</span></span>
    <span class="pile" style="gap:4px;align-items:flex-end">${r.statut === "demande" ? pastille("demande") : pastille(p.etat)}${r.statut === "fait" ? '<span class="pastille faite">Faite</span>' : ""}</span>
  </button>`;
}

function ongletAgenda() {
  const d = P.data, auj = aujourdhui();
  const jours = P.vue === "jour" ? [P.jour] : Array.from({ length: 7 }, (_, i) => ajouterJours(lundiDe(P.jour), i));
  const titre = P.vue === "jour" ? maj(jourLong(P.jour)) : `Semaine du ${numJour(jours[0])} ${jourLong(jours[0]).split(" ").pop()}`;
  const attente = d.rdv.filter(r => r.statut !== "annule" && +r.acompte > 0 && !r.acompte_recu && r.debut >= new Date().toISOString());
  const blocs = jours.map(j => {
    const liste = trier(d.rdv.filter(r => ymd(r.debut) === j));
    const ferme = d.fermetures.filter(f => ymd(f.debut) <= j && ymd(new Date(+new Date(f.fin) - 1)) >= j);
    const ouvertures = (d.ouvertures || []).filter(o => ymd(o.debut) === j);
    const ouvert = d.horaires.some(h => h.jour === jourSemaine(j)) || ouvertures.length > 0;
    if (P.vue === "semaine" && !liste.length && !ferme.length && !ouvertures.length) return "";
    const actifs = liste.filter(r => r.statut !== "annule");
    return `${P.vue === "semaine" ? `<div class="jour-titre">${jourLong(j)}</div>` : ""}
      ${ferme.map(f => `<div class="carte entre bloc-ferme"><span>Bloqué${f.motif ? " · " + esc(f.motif) : ""} <span class="doux">${heure(f.debut)} – ${heure(f.fin)}</span></span>
        <button class="lien" data-a="suppr-fermeture" data-id="${esc(f.id)}">Rouvrir</button></div>`).join("")}
      ${ouvertures.map(o => `<div class="carte entre bloc-ouvert"><span>Ouvert en plus <span class="doux">${heure(o.debut)} – ${heure(o.fin)}</span></span>
        <button class="lien" data-a="suppr-ouverture" data-id="${esc(o.id)}">Retirer</button></div>`).join("")}
      ${liste.map(r => carteRdv(r)).join("")}
      ${P.vue === "jour" && !liste.length ? `<p class="vide">${ouvert ? "Aucun rendez-vous ce jour-là." : "Jour de fermeture."}</p>` : ""}
      ${P.vue === "jour" && actifs.length ? `<p class="doux centre">${actifs.length} RDV · ${euros(actifs.reduce((s, r) => s + +r.prix, 0))}</p>` : ""}`;
  }).join("");
  return `${entete(marque, `<button class="icone" data-a="nouveau-rdv" aria-label="Nouveau rendez-vous">${ICONES.plus}</button>`)}
  <div class="pile">
    ${attente.length ? `<button class="carte entre" data-a="onglet" data-o="chiffres" style="border:none;text-align:left">
      <span><strong>${attente.length} acompte${attente.length > 1 ? "s" : ""} en attente</strong><br><span class="doux">À vérifier dans Chiffres</span></span>${ICONES.suivant.replace("<svg", '<svg width="20"')}</button>` : ""}
    <div class="entre">
      <div class="bascule"><button data-a="vue" data-v="jour" class="${P.vue === "jour" ? "actif" : ""}">Jour</button><button data-a="vue" data-v="semaine" class="${P.vue === "semaine" ? "actif" : ""}">Semaine</button></div>
      ${P.jour !== auj ? `<button class="lien" data-a="aujourdhui">Aujourd'hui</button>` : ""}
    </div>
    <div class="nav-date">
      <button class="icone" data-a="decaler" data-n="${P.vue === "jour" ? -1 : -7}" aria-label="Précédent">${ICONES.retour}</button>
      <strong>${titre}</strong>
      <button class="icone" data-a="decaler" data-n="${P.vue === "jour" ? 1 : 7}" aria-label="Suivant">${ICONES.suivant}</button>
    </div>
    ${blocs || `<p class="vide">Aucun rendez-vous cette semaine.</p>`}
    <div class="ligne">
      <button class="btn clair petit" data-a="bloquer" style="flex:1">Bloquer un créneau</button>
      <button class="btn clair petit" data-a="ouvrir-creneau" style="flex:1">Ouvrir un créneau</button>
    </div>
    <p class="doux petit">Bloquer : plus de réservation en ligne sur ce moment. Ouvrir : un créneau réservable en plus de tes horaires.</p>
  </div>`;
}

// ---------- Fiche rendez-vous ----------
function messages(r, c) {
  const reg = P.data.reglages, p = paiement(r), quand = `${jourLong(ymd(r.debut))} à ${heure(r.debut)}`;
  const adresse = [reg.adresse && "Adresse : " + reg.adresse, reg.infos_acces].filter(Boolean).join("\n");
  const acompte = +r.acompte > 0
    ? (r.acompte_recu ? `Acompte de ${euros(r.acompte)} bien reçu, merci !` : `Pour le confirmer, merci de verser l'acompte de ${euros(r.acompte)}${reg.paiement_acompte ? " : " + reg.paiement_acompte : "."}`)
    : "";
  return {
    confirmation: [`Bonjour ${c.prenom} ! Votre rendez-vous « ${r.prestation_nom} » est bien noté le ${quand} chez ${reg.nom_salon}.`, acompte, adresse,
      `Reste à régler sur place : ${euros(p.reste)}.`, "À très vite !"].filter(Boolean).join("\n\n"),
    rappel: [`Bonjour ${c.prenom} ! Petit rappel : je vous attends le ${quand} pour votre ${r.prestation_nom.toLowerCase()}.`, adresse,
      "Pensez à venir sans maquillage sur les yeux. À demain !"].filter(Boolean).join("\n\n")
  };
}

function feuilleRdv(r) {
  const c = cliente(r.cliente_id), p = paiement(r), annule = r.statut === "annule";
  const m = c ? messages(r, c) : null;
  const interrupteur = (champ, label, montant) => `
    <label class="interrupteur"><span>${label} <span class="doux">(${euros(montant)})</span></span>
      <input type="checkbox" data-a="basculer" data-champ="${champ}" ${r[champ] ? "checked" : ""} ${annule ? "disabled" : ""}></label>
    ${r[champ] ? `<div class="deux">
      <label class="champ">Reçu le<input type="date" data-maj="${champ}_le" value="${esc(r[champ + "_le"] || "")}"></label>
      <label class="champ">Moyen<select data-maj="${champ.replace("_recu", "_mode")}">${options(MODES.map(x => [x, x || "—"]), r[champ.replace("_recu", "_mode")])}</select></label>
    </div>` : ""}`;
  return `${entete(fermer, `<span class="etape"></span>`)}
  <div class="pile">
    <div>${r.source === "en_ligne" ? '<div class="etiquette">Réservé en ligne</div>' : ""}<h1>${esc(r.prestation_nom)}</h1>
      <p>${maj(jourLong(ymd(r.debut)))} · ${heure(r.debut)} – ${heure(r.fin)}</p></div>
    ${annule ? `<div class="err">Rendez-vous annulé</div>` : ""}
    ${r.statut === "demande" ? `<div class="carte pile demande-a-valider">
      <strong>Demande à valider</strong>
      <p class="doux">${c && c.email ? "La cliente reçoit un e-mail dès que tu acceptes (avec l'adresse) ou refuses." : "Préviens la cliente par SMS une fois ta décision prise."}</p>
      <div class="ligne"><button class="btn vert" data-a="accepter" style="flex:1">Accepter</button>
        <button class="btn danger ${armé("refuser") ? "confirmer" : ""}" data-a="refuser">${armé("refuser") ? "Confirmer le refus" : "Refuser"}</button></div>
    </div>` : ""}
    <div class="carte pile">
      ${c ? `<button class="entre lien" data-a="ouvrir-cliente" data-id="${esc(c.id)}" style="text-decoration:none;padding:0">
          <span class="qui" style="font-size:18px">${esc(nomDe(c))}</span>${ICONES.suivant.replace("<svg", '<svg width="20"')}</button>
        <div class="ligne" style="flex-wrap:wrap">
          ${c.tel ? `<a class="btn petit clair" href="tel:${esc(c.tel)}">Appeler</a><a class="btn petit clair" href="${esc(smsLien(c.tel, ""))}">SMS</a>` : ""}
          ${c.email ? `<a class="btn petit clair" href="mailto:${esc(c.email)}">E-mail</a>` : ""}
        </div>` : `<span class="doux">Cliente supprimée</span>`}
    </div>
    <div class="carte pile" style="gap:4px">
      <div class="entre"><span class="etiquette">Paiement</span>${pastille(p.etat)}</div>
      <div class="entre" style="padding-top:8px"><span>Prix total</span><strong>${euros(p.prix)}</strong></div>
      ${+r.acompte > 0 ? interrupteur("acompte_recu", "Acompte reçu", r.acompte) : `<p class="doux">Pas d'acompte pour ce rendez-vous.</p>`}
      ${interrupteur("solde_recu", +r.acompte > 0 ? "Reste payé" : "Payé", p.prix - +r.acompte)}
      <div class="entre bloc"><span>Reste à payer</span><strong class="gros" style="font-size:26px">${euros(p.reste)}</strong></div>
    </div>
    ${annule || r.statut === "demande" ? "" : r.statut === "fait"
      ? `<div class="ok entre"><span>Prestation faite</span><button class="lien" data-a="statut" data-s="a_venir" style="padding:0">Annuler</button></div>`
      : `<button class="btn large" data-a="statut" data-s="fait">${ICONES.coche.replace("<svg", '<svg width="20"')} Prestation faite</button>`}
    <form class="carte pile" data-f="note">
      <label class="champ">Note de la prestation
        <textarea name="note" placeholder="Courbure, longueur, épaisseur, colle utilisée, remarques…">${esc(r.note)}</textarea></label>
      <button class="btn petit" type="submit">Enregistrer la note</button>
    </form>
    ${annule || r.statut === "demande" ? "" : carteMapping(r)}
    ${m && c.tel && !annule && r.statut !== "demande" ? `<div class="carte pile">
      <span class="etiquette">Envoyer un message</span>
      <p class="doux">La confirmation contient l'adresse et les infos d'accès.</p>
      <div class="ligne" style="flex-wrap:wrap"><strong style="width:100%">Confirmation</strong>
        <a class="btn petit" href="${esc(smsLien(c.tel, m.confirmation))}">SMS</a>
        <a class="btn petit" href="${esc(waLien(c.tel, m.confirmation))}" target="_blank" rel="noopener">WhatsApp</a></div>
      <div class="ligne" style="flex-wrap:wrap"><strong style="width:100%">Rappel la veille</strong>
        <a class="btn petit clair" href="${esc(smsLien(c.tel, m.rappel))}">SMS</a>
        <a class="btn petit clair" href="${esc(waLien(c.tel, m.rappel))}" target="_blank" rel="noopener">WhatsApp</a></div>
    </div>` : ""}
    <div class="ligne" style="flex-wrap:wrap">
      <button class="btn clair petit" data-a="modifier-rdv">Modifier</button>
      ${annule
        ? `<button class="btn clair petit" data-a="statut" data-s="a_venir">Rétablir</button>
           <button class="btn danger petit ${armé("suppr-rdv") ? "confirmer" : ""}" data-a="supprimer-rdv">${armé("suppr-rdv") ? "Appuie encore pour supprimer" : "Supprimer"}</button>`
        : r.statut === "demande" ? "" : `<button class="btn danger petit ${armé("annuler-rdv") ? "confirmer" : ""}" data-a="annuler-rdv">${armé("annuler-rdv") ? "Appuie encore pour annuler" : "Annuler le RDV"}</button>`}
    </div>
  </div>`;
}

// ---------- Schéma de la pose (mapping de l'œil) ----------
function zonesProposees(r) {
  if (r.mapping && r.mapping.length) return r.mapping;
  // Par défaut : le schéma de sa dernière pose, sinon 5 zones
  const avant = P.data.rdv.filter(x => x.cliente_id && x.cliente_id === r.cliente_id && x.id !== r.id && x.mapping && x.mapping.length)
    .sort((a, b) => (a.debut < b.debut ? 1 : -1))[0];
  return avant ? avant.mapping : MAPPING_DEFAUT;
}
function carteMapping(r) {
  const edition = P.mapEdit && P.mapEdit.id === r.id;
  if (!edition) return `<div class="carte pile">
      <div class="entre"><span class="etiquette">Schéma de la pose</span>${r.diametre ? `<span class="doux">diamètre ${esc(r.diametre)}</span>` : ""}</div>
      ${r.mapping && r.mapping.length ? dessinOeil(r.mapping) : `<p class="doux">Pas encore de schéma pour ce rendez-vous.</p>`}
      <button class="btn clair petit" data-a="editer-mapping">${r.mapping && r.mapping.length ? "Modifier le schéma" : "Remplir le schéma"}</button>
    </div>`;
  const z = P.mapEdit.zones;
  return `<form class="carte pile" data-f="mapping">
    <span class="etiquette">Schéma de la pose</span>
    ${dessinOeil(z)}
    <p class="doux petit">Du coin interne (zone 1) au coin externe. Longueur en mm, courbure C, CC ou D.</p>
    ${z.map((x, i) => `<div class="zone">
      <span class="num">${i + 1}</span>
      <label class="champ">Longueur<input name="l${i}" type="number" min="4" max="20" step="0.5" inputmode="decimal" value="${esc(x.l)}" data-a="zone"></label>
      <label class="champ">Courbure<select name="c${i}" data-a="zone">${options(["B", "C", "CC", "D", "L"].map(v => [v, v]), x.c)}</select></label>
    </div>`).join("")}
    <div class="ligne">
      <button type="button" class="btn clair petit" data-a="zone-moins" ${z.length <= 2 ? "disabled" : ""}>– Retirer une zone</button>
      <button type="button" class="btn petit" data-a="zone-plus" ${z.length >= 9 ? "disabled" : ""}>+ Ajouter une zone</button>
    </div>
    <label class="champ">Diamètre / épaisseur<input name="diametre" value="${esc(P.mapEdit.diametre)}" placeholder="0,07"></label>
    <div class="ligne"><button class="btn petit" type="submit">Enregistrer le schéma</button><button type="button" class="lien" data-a="annuler-mapping">Annuler</button></div>
  </form>`;
}
// Relit les zones saisies (avant d'ajouter/retirer une zone, ou d'enregistrer)
function lireZones(form) {
  return P.mapEdit.zones.map((z, i) => ({ l: +String(form["l" + i].value).replace(",", ".") || z.l, c: form["c" + i].value }));
}

// ---------- Bloquer ou ouvrir un créneau ----------
function feuilleFormCreneau(f) {
  const bloquer = f.mode === "bloquer";
  return `${entete(fermer)}
  <form class="pile" data-f="creneau" novalidate>
    <h1>${bloquer ? "Bloquer un créneau" : "Ouvrir un créneau"}</h1>
    <p class="doux">${bloquer ? "Les clientes ne pourront pas réserver sur ce moment (tu peux toujours y ajouter un RDV toi-même)." : "Ce moment devient réservable en ligne, même en dehors de tes horaires habituels."}</p>
    <label class="champ">Jour<input name="jour" type="date" value="${esc(f.jour)}" required></label>
    <div class="deux"><label class="champ">De<input name="de" type="time" step="300" value="${bloquer ? "" : "10:00"}" ${bloquer ? "" : "required"}></label>
      <label class="champ">À<input name="a" type="time" step="300" value="${bloquer ? "" : "12:00"}" ${bloquer ? "" : "required"}></label></div>
    ${bloquer ? `<p class="doux petit">Sans heures = toute la journée.</p><label class="champ">Motif (pour toi)<input name="motif" placeholder="Rendez-vous perso…"></label>` : ""}
    <div class="zone-err"></div>
    <button class="btn large" type="submit">${bloquer ? "Bloquer" : "Ouvrir"}</button>
  </form>`;
}

// ---------- Formulaire rendez-vous (nouveau ou modifier) ----------
function feuilleFormRdv(f) {
  const d = P.data, r = f.id ? rdvDe(f.id) : null;
  const presta = r ? d.prestations.find(p => p.id === r.prestation_id) : null;
  const clientes = [...d.clientes].sort((a, b) => nomDe(a).localeCompare(nomDe(b), "fr"));
  const val = {
    cliente_id: r ? r.cliente_id || "" : f.clienteId || "",
    prestation_id: r ? r.prestation_id || "" : "",
    jour: r ? ymd(r.debut) : f.jour || P.jour, heure: r ? hm(r.debut) : "",
    duree_min: r ? Math.round((new Date(r.fin) - new Date(r.debut)) / 60000) : "",
    prix: r ? r.prix : "", acompte: r ? r.acompte : "", note: r ? r.note : ""
  };
  return `${entete(fermer)}
  <form class="pile" data-f="rdv" novalidate>
    <h1>${r ? "Modifier le RDV" : "Nouveau rendez-vous"}</h1>
    <label class="champ">Cliente<select name="cliente_id" data-a="choix-cliente">
      ${options([["", "Choisir…"], ["nouvelle", "+ Nouvelle cliente"], ...clientes.map(c => [c.id, nomDe(c) + (c.tel ? " · " + c.tel : "")])], val.cliente_id)}</select></label>
    <div class="carte pile nouvelle-cliente" ${val.cliente_id === "nouvelle" ? "" : "hidden"}>
      <div class="deux"><label class="champ">Prénom<input name="c_prenom" autocomplete="off"></label><label class="champ">Nom<input name="c_nom" autocomplete="off"></label></div>
      <label class="champ">Téléphone<input name="c_tel" type="tel" autocomplete="off"></label>
      <label class="champ">E-mail<input name="c_email" type="email" autocomplete="off"></label>
    </div>
    <label class="champ">Prestation<select name="prestation_id" data-a="choix-presta">
      ${options([["", "Choisir…"], ...d.prestations.map(p => [p.id, p.nom + (p.actif ? "" : " (cachée)")]), ...(r && !presta ? [["", r.prestation_nom]] : [])], val.prestation_id)}</select></label>
    <div class="deux"><label class="champ">Date<input name="jour" type="date" value="${esc(val.jour)}" required></label>
      <label class="champ">Heure<input name="heure" type="time" step="300" value="${esc(val.heure)}" required></label></div>
    <div class="deux"><label class="champ">Durée (min)<input name="duree_min" type="number" min="5" step="5" inputmode="numeric" value="${esc(val.duree_min)}"></label>
      <label class="champ">Prix (€)<input name="prix" type="number" min="0" step="0.01" inputmode="decimal" value="${esc(val.prix)}"></label></div>
    <label class="champ">Acompte demandé (€, 0 = pas d'acompte)<input name="acompte" type="number" min="0" step="0.01" inputmode="decimal" value="${esc(val.acompte)}"></label>
    ${r ? "" : `<label class="champ">Note<textarea name="note" placeholder="Facultatif">${esc(val.note)}</textarea></label>`}
    <div class="zone-err"></div>
    <button class="btn large" type="submit">Enregistrer</button>
  </form>`;
}

async function enregistrerRdv(form) {
  const d = P.data, f = P.feuille, ancien = f.id ? rdvDe(f.id) : null, v = Object.fromEntries(new FormData(form));
  const erreur = t => { form.querySelector(".zone-err").innerHTML = `<div class="err" role="alert">${t}</div>`; };
  const presta = d.prestations.find(p => String(p.id) === v.prestation_id);
  if (!v.cliente_id) return erreur("Choisis la cliente.");
  if (v.cliente_id === "nouvelle" && !v.c_prenom.trim()) return erreur("Indique au moins le prénom de la nouvelle cliente.");
  if (!presta && !ancien) return erreur("Choisis la prestation.");
  if (!v.jour || !v.heure) return erreur("Indique la date et l'heure.");
  const min = +v.duree_min || (presta ? presta.duree_min : 0), prix = v.prix === "" ? (presta ? +presta.prix : 0) : +v.prix;
  const acompte = v.acompte === "" ? 0 : +v.acompte;
  if (!(min >= 5)) return erreur("Indique la durée.");
  if (acompte > prix) return erreur("L'acompte ne peut pas dépasser le prix.");
  const debut = dateParis(v.jour, v.heure), fin = new Date(+debut + min * 60000);
  const conflit = d.rdv.find(x => x.id !== f.id && x.statut !== "annule" && new Date(x.debut) < fin && new Date(x.fin) > debut);
  const signature = debut.toISOString() + min;
  if (conflit && P.forcer !== signature) {
    P.forcer = signature;
    return erreur(`Attention : ça chevauche le RDV de ${esc(nomDe(cliente(conflit.cliente_id)))} (${heure(conflit.debut)} – ${heure(conflit.fin)}). Appuie encore sur Enregistrer pour confirmer.`);
  }
  const bouton = form.querySelector("[type=submit]"); bouton.disabled = true;
  try {
    let clienteId = v.cliente_id;
    if (clienteId === "nouvelle") {
      const c = await API.ajouter("clientes", { prenom: v.c_prenom.trim(), nom: v.c_nom.trim(), tel: v.c_tel.replace(/[^0-9+]/g, ""), email: v.c_email.trim().toLowerCase() });
      remplacer("clientes", c); clienteId = c.id;
    }
    const ligne = { cliente_id: clienteId, debut: debut.toISOString(), fin: fin.toISOString(), prix, acompte };
    if (presta) Object.assign(ligne, { prestation_id: presta.id, prestation_nom: presta.nom });
    let r;
    if (ancien) r = await API.modifier("rdv", ancien.id, ligne);
    else r = await API.ajouter("rdv", { ...ligne, note: v.note || "", statut: "a_venir" });
    remplacer("rdv", r);
    P.forcer = null; P.jour = v.jour; P.onglet = "agenda";
    P.feuille = { type: "rdv", id: r.id };
    toast(ancien ? "Rendez-vous modifié" : "Rendez-vous ajouté");
  } catch (e) { bouton.disabled = false; return erreur("Pas enregistré : " + esc(e.message)); }
  dessiner();
}

// ---------- Accueil ----------
function ongletAccueil() {
  const d = P.data, auj = aujourdhui(), maintenant = new Date().toISOString();
  const r = d.reglages;
  const duJour = trier(d.rdv.filter(x => ymd(x.debut) === auj && x.statut !== "annule" && x.statut !== "demande"));
  const demandes = trier(d.rdv.filter(x => x.statut === "demande" && x.fin >= maintenant));
  const lundi = lundiDe(auj), dimanche = ajouterJours(lundi, 6);
  const semaine = d.rdv.filter(x => x.statut === "fait" && ymd(x.debut) >= lundi && ymd(x.debut) <= dimanche);
  const ca = semaine.reduce((s, x) => s + +x.prix, 0);
  // Clientes à venir : les prochains RDV (7 jours), une ligne par cliente
  const vues = new Set();
  const aVenir = trier(d.rdv.filter(x => x.statut === "a_venir" && x.debut >= maintenant && ymd(x.debut) <= ajouterJours(auj, 7)))
    .filter(x => x.cliente_id && !vues.has(x.cliente_id) && vues.add(x.cliente_id)).slice(0, 5);
  const dernierePose = id => d.rdv.filter(x => x.cliente_id === id && x.statut === "fait").sort((a, b) => (a.debut < b.debut ? 1 : -1))[0];
  return `<header class="entete">
      <div><div class="doux">${maj(jourLong(auj))}</div><h1 style="font-size:28px">Bonjour${r.prenom_pro ? " " + esc(r.prenom_pro) : ""}</h1></div>
      <button class="icone" data-a="nouveau-rdv" aria-label="Nouveau rendez-vous">${ICONES.plus}</button>
    </header>
  <div class="pile">
    ${demandes.length ? `<div class="entre"><h3>${demandes.length} demande${demandes.length > 1 ? "s" : ""} à valider</h3></div>
      ${demandes.map(x => carteRdv(x, true)).join("")}` : ""}
    ${!DEMO_MODE && d.clientes.length && (!derniereSauvegarde() || Date.now() - new Date(derniereSauvegarde()) > 30 * 864e5)
      ? `<button class="carte entre" data-a="onglet" data-o="reglages" style="border:none;text-align:left"><span>Pense à sauvegarder tes données (Réglages → Sauvegarde).</span>${ICONES.suivant}</button>` : ""}
    <div class="entre"><h3>Aujourd'hui, ${duJour.length} rendez-vous</h3><button class="lien" data-a="onglet" data-o="agenda">Voir l'agenda</button></div>
    ${duJour.length ? duJour.map(x => carteRdv(x)).join("") : `<p class="doux">Pas de rendez-vous aujourd'hui.</p>`}
    <button class="carte vert entre" data-a="onglet" data-o="chiffres">
      <span><span class="petit">Chiffre d'affaires de la semaine</span><br><span class="gros">${euros(ca)}</span><br>
      <span class="petit">${semaine.length} pose${semaine.length > 1 ? "s" : ""} honorée${semaine.length > 1 ? "s" : ""}</span></span>${ICONES.suivant.replace("<svg", '<svg width="24"')}</button>
    <h3>Clientes à venir</h3>
    ${aVenir.length ? `<div class="pile" style="gap:8px">${aVenir.map(x => {
      const c = cliente(x.cliente_id), f = fideliteDe(c.id, d.rdv, d.fidelite), der = dernierePose(c.id);
      return `<button class="rdv" data-a="ouvrir-cliente" data-id="${esc(c.id)}" style="grid-template-columns:44px 1fr auto">
        ${avatar(c, 44)}
        <span><span class="qui">${esc(nomDe(c))}</span><br><span class="doux">${maj(jourLong(ymd(x.debut)))} ${heure(x.debut)}${der ? " · dernière : " + esc(der.prestation_nom) : " · 1re visite"}</span></span>
        ${f.niveau ? `<span class="pastille niveau">${esc(f.niveau.nom)}</span>` : ""}</button>`;
    }).join("")}</div>` : `<p class="doux">Personne dans les 7 prochains jours.</p>`}
  </div>`;
}

// Rond avec la photo de la cliente, sinon ses initiales
function avatar(c, taille = 44) {
  const style = `width:${taille}px;height:${taille}px;font-size:${Math.round(taille * 0.36)}px`;
  if (c && c.photo) return `<img class="avatar" src="${esc(c.photo)}" alt="" style="${style}">`;
  const ini = c ? ((c.prenom || "")[0] || "") + ((c.nom || "")[0] || "") : "?";
  return `<span class="avatar" style="${style}" aria-hidden="true">${esc(ini.toUpperCase())}</span>`;
}

// ---------- Chiffres (poses, chiffre d'affaires, encaissements) ----------
function periodeChiffres() {
  const ref = P.refChiffres;
  if (P.periode === "semaine") { const l = lundiDe(ref); return { du: l, au: ajouterJours(l, 6), titre: `Semaine du ${numJour(l)} ${jourLong(l).split(" ").pop()}` }; }
  if (P.periode === "annee") return { du: ref.slice(0, 4) + "-01-01", au: ref.slice(0, 4) + "-12-31", titre: ref.slice(0, 4) };
  const m = ref.slice(0, 7), [a, mo] = m.split("-").map(Number);
  return { du: m + "-01", au: new Date(Date.UTC(a, mo, 0)).toISOString().slice(0, 10), titre: maj(moisLong(m)) };
}
function decalerPeriode(n) {
  const ref = P.refChiffres;
  if (P.periode === "semaine") P.refChiffres = ajouterJours(ref, 7 * n);
  else if (P.periode === "annee") P.refChiffres = (+ref.slice(0, 4) + n) + "-01-01";
  else { const [a, m] = ref.split("-").map(Number); P.refChiffres = new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 10); }
}

function ongletChiffres() {
  const d = P.data, now = Date.now(), { du, au, titre } = periodeChiffres();
  const dans = j => j >= du && j <= au;
  const paiements = [];
  d.rdv.forEach(r => {
    const c = nomDe(cliente(r.cliente_id));
    if (+r.acompte > 0 && r.acompte_recu && r.acompte_recu_le) paiements.push({ r, c, le: r.acompte_recu_le, quoi: "Acompte", mode: r.acompte_mode, montant: +r.acompte });
    if (r.solde_recu && r.solde_recu_le && +r.prix - +r.acompte > 0) paiements.push({ r, c, le: r.solde_recu_le, quoi: +r.acompte > 0 ? "Reste" : "Paiement", mode: r.solde_mode, montant: +r.prix - +r.acompte });
  });
  const recus = paiements.filter(x => dans(x.le)).sort((a, b) => (a.le < b.le ? 1 : -1));
  const encaisse = recus.reduce((s, x) => s + x.montant, 0);
  const faits = d.rdv.filter(r => r.statut === "fait" && dans(ymd(r.debut)));
  const ca = faits.reduce((s, r) => s + +r.prix, 0);
  const rdvP = trier(d.rdv.filter(r => dans(ymd(r.debut)) && r.statut !== "annule" && r.statut !== "demande")).map(r => ({ r, p: paiement(r, now) }));
  const attente = rdvP.filter(x => x.p.attente > 0), aVenir = rdvP.filter(x => x.p.aVenir > 0);
  const somme = (l, k) => l.reduce((s, x) => s + x.p[k], 0);
  const ligneRdv = (x, k) => `<button data-a="ouvrir-rdv" data-id="${esc(x.r.id)}">
    <span><strong>${esc(nomDe(cliente(x.r.cliente_id)))}</strong><br><span class="doux">${maj(jourLong(ymd(x.r.debut)))} · ${esc(x.r.prestation_nom)}${k === "attente" && +x.r.acompte > 0 && !x.r.acompte_recu ? " · acompte non reçu" : ""}</span></span>
    <strong>${euros(x.p[k])}</strong></button>`;
  const bouton = (v, t) => `<button data-a="periode" data-v="${v}" class="${P.periode === v ? "actif" : ""}">${t}</button>`;
  return `${entete(marque)}
  <div class="pile">
    <h1>Chiffres</h1>
    <div class="bascule">${bouton("semaine", "Semaine")}${bouton("mois", "Mois")}${bouton("annee", "Année")}</div>
    <div class="nav-date">
      <button class="icone" data-a="decaler-periode" data-n="-1" aria-label="Période précédente">${ICONES.retour}</button>
      <strong>${titre}</strong>
      <button class="icone" data-a="decaler-periode" data-n="1" aria-label="Période suivante">${ICONES.suivant}</button>
    </div>
    <div class="tuiles" style="grid-template-columns:1fr 1fr">
      <div class="tuile vert"><small>Chiffre d'affaires</small><b>${euros(ca)}</b></div>
      <div class="tuile"><small>Poses honorées</small><b>${faits.length}</b></div>
    </div>
    <div class="tuiles">
      <div class="tuile encaisse"><small>Encaissé</small><b>${euros(encaisse)}</b></div>
      <div class="tuile"><small>En attente</small><b>${euros(somme(attente, "attente"))}</b></div>
      <div class="tuile"><small>À venir</small><b>${euros(somme(aVenir, "aVenir"))}</b></div>
    </div>
    <p class="doux">Chiffre d'affaires = prestations faites. « Encaissé » compte les paiements à la date où tu les as reçus.</p>
    <h3>En attente</h3>
    ${attente.length ? `<div class="liste">${attente.map(x => ligneRdv(x, "attente")).join("")}</div>` : `<p class="doux">Rien en attente sur cette période.</p>`}
    <h3>Encaissements reçus</h3>
    ${recus.length ? `<div class="liste">${recus.map(x => `<button data-a="ouvrir-rdv" data-id="${esc(x.r.id)}">
      <span><strong>${esc(x.c)}</strong><br><span class="doux">${numJour(x.le)}/${x.le.slice(5, 7)} · ${x.quoi}${x.mode ? " · " + esc(x.mode) : ""}</span></span>
      <strong>${euros(x.montant)}</strong></button>`).join("")}</div>` : `<p class="doux">Aucun paiement reçu sur cette période.</p>`}
    <h3>À venir</h3>
    ${aVenir.length ? `<div class="liste">${aVenir.map(x => ligneRdv(x, "aVenir")).join("")}</div>` : `<p class="doux">Rien à venir sur cette période.</p>`}
  </div>`;
}

// ---------- Clientes ----------
const sansAccent = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
function listeClientes() {
  const q = sansAccent(P.recherche).trim(), d = P.data;
  const liste = d.clientes.filter(c => !q || sansAccent(`${c.prenom} ${c.nom} ${c.tel} ${c.email}`).includes(q))
    .sort((a, b) => nomDe(a).localeCompare(nomDe(b), "fr"));
  if (!liste.length) return `<p class="vide">${d.clientes.length ? "Aucune cliente trouvée." : "Pas encore de cliente."}</p>`;
  return `<div class="liste">${liste.map(c => {
    const faits = d.rdv.filter(r => r.cliente_id === c.id && r.statut === "fait");
    const der = faits.map(r => r.debut).sort().pop();
    return `<button data-a="ouvrir-cliente" data-id="${esc(c.id)}"><span><strong>${esc(nomDe(c))}</strong><br><span class="doux">${esc(c.tel)}</span></span>
      <span class="doux" style="text-align:right">${faits.length} visite${faits.length > 1 ? "s" : ""}${der ? "<br>" + numJour(ymd(der)) + "/" + ymd(der).slice(5, 7) + "/" + ymd(der).slice(2, 4) : ""}</span></button>`;
  }).join("")}</div>`;
}
function ongletClientes() {
  return `${entete(marque, `<button class="icone" data-a="nouvelle-cliente" aria-label="Nouvelle cliente">${ICONES.plus}</button>`)}
  <div class="pile">
    <h1>Clientes</h1>
    <input type="search" data-a="recherche" placeholder="Rechercher (nom, téléphone…)" value="${esc(P.recherche)}" aria-label="Rechercher une cliente">
    <div id="liste-clientes">${listeClientes()}</div>
  </div>`;
}

function feuilleCliente(c) {
  const d = P.data, rdv = d.rdv.filter(r => r.cliente_id === c.id).sort((a, b) => (a.debut < b.debut ? 1 : -1));
  const ps = rdv.map(r => paiement(r));
  const paye = ps.reduce((s, p) => s + p.encaisse, 0);
  const f = fideliteDe(c.id, d.rdv, d.fidelite);
  const parrain = c.parrain_id ? cliente(c.parrain_id) : null;
  const filleules = d.clientes.filter(x => x.parrain_id === c.id);
  const derniere = rdv.find(r => r.statut === "fait");
  const anniv = c.anniversaire ? `${+c.anniversaire.slice(8, 10)} ${_f({ month: "long" }).format(_utc(c.anniversaire))}` : "";
  const age = c.anniversaire && c.anniversaire.slice(0, 4) > "1900" ? Math.floor((Date.now() - _utc(c.anniversaire)) / 31557600000) : null;
  const detail = (l, v) => v ? `<div class="detail"><span class="doux">${l}</span><span>${v}</span></div>` : "";
  return `${entete(fermer)}
  <div class="pile centre">
    ${avatar(c, 84)}
    <h1>${esc(nomDe(c))}</h1>
    <p class="doux">${[c.instagram && "@" + esc(c.instagram.replace(/^@/, "")), esc(c.tel)].filter(Boolean).join(" · ")}</p>
    <div class="ligne" style="justify-content:center;flex-wrap:wrap;gap:6px">
      <span class="pastille niveau">${f.niveau ? esc(f.niveau.nom) + " · " : ""}${f.poses} pose${f.poses > 1 ? "s" : ""}</span>
      ${parrain ? `<button class="pastille parrain" data-a="ouvrir-cliente" data-id="${esc(parrain.id)}" style="border:none">Parrainée par ${esc(nomDe(parrain))}</button>` : ""}
    </div>
    ${f.niveau && f.niveau.avantage ? `<p class="doux petit">Avantage : ${esc(f.niveau.avantage)}</p>` : ""}
    ${f.prochain ? `<p class="doux petit">Encore ${f.prochain.poses_min - f.poses} pose${f.prochain.poses_min - f.poses > 1 ? "s" : ""} avant ${esc(f.prochain.nom)}</p>` : ""}
  </div>
  <div class="pile" style="margin-top:12px">
    <div class="carte pile" style="gap:6px">
      <h3>Ses petits détails</h3>
      ${detail("Boisson", esc(c.boisson))}${detail("Anniversaire", anniv + (age !== null ? ` (${age} ans)` : ""))}
      ${detail("Allergies", c.allergies_accord ? esc(c.allergies) : "")}${detail("Elle aime", esc(c.aime))}
      ${detail("E-mail", c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : "")}
      ${filleules.length ? detail("A parrainé", filleules.map(x => esc(nomDe(x))).join(", ")) : ""}
      ${!c.boisson && !anniv && !c.allergies && !c.aime ? `<p class="doux">Rien de noté pour l'instant.</p>` : ""}
      <button class="lien" data-a="modifier-cliente" style="align-self:flex-start">Compléter la fiche</button>
    </div>
    ${derniere ? `<button class="carte pile" data-a="ouvrir-rdv" data-id="${esc(derniere.id)}" style="border:none;text-align:left;gap:6px">
      <span class="entre"><h3>Dernière pose · ${numJour(ymd(derniere.debut))} ${jourLong(ymd(derniere.debut)).split(" ").pop()}</h3><span class="doux petit">Voir le détail</span></span>
      <span>${esc(derniere.prestation_nom)}${derniere.diametre ? " · diamètre " + esc(derniere.diametre) : ""}</span>
      ${derniere.mapping && derniere.mapping.length ? dessinOeil(derniere.mapping) : ""}
      ${derniere.note ? `<span class="doux texte-pre">${esc(derniere.note)}</span>` : ""}
    </button>` : ""}
    <form class="carte pile" data-f="notes-cliente">
      <label class="champ">Notes sur la cliente<textarea name="notes" placeholder="Préférences, remarques…">${esc(c.notes)}</textarea></label>
      <button class="btn petit" type="submit">Enregistrer</button>
    </form>
    <div class="ligne">
      <button class="btn large vert" data-a="nouveau-rdv" data-cliente="${esc(c.id)}" style="flex:1">Nouveau rendez-vous</button>
      ${c.tel ? `<a class="btn clair" href="tel:${esc(c.tel)}" aria-label="Appeler" style="padding:0 16px">${ICONES.tel.replace("<svg", '<svg width="22"')}</a>` : ""}
    </div>
    <div class="carte pile" style="gap:4px">
      <div class="entre"><h3>Historique</h3><span class="doux">${euros(paye)} payés</span></div>
      ${rdv.length ? rdv.map(r => `<button class="entre ligne-histo ${r.statut === "annule" ? "annule" : ""}" data-a="ouvrir-rdv" data-id="${esc(r.id)}">
        <span>${numJour(ymd(r.debut))}/${ymd(r.debut).slice(5, 7)}/${ymd(r.debut).slice(2, 4)} · ${esc(r.prestation_nom)}</span>
        <span>${r.statut === "demande" ? pastille("demande") : euros(r.prix)}</span></button>`).join("") : `<p class="doux">Pas encore de rendez-vous.</p>`}
    </div>
    <div class="ligne" style="flex-wrap:wrap;margin-top:8px">
      <button class="btn danger petit ${armé("suppr-cliente") ? "confirmer" : ""}" data-a="supprimer-cliente">${armé("suppr-cliente") ? "Appuie encore pour supprimer" : "Supprimer la cliente"}</button>
    </div>
    <p class="doux petit">RGPD : si une cliente le demande, supprime sa fiche. Ses rendez-vous passés restent dans les chiffres, sans son nom.</p>
  </div>`;
}

function feuilleFormCliente(f) {
  const c = f.id ? cliente(f.id) : { ...CLIENTE_VIDE };
  const photo = f.photo !== undefined ? f.photo : c.photo;
  const champ = (n, l, t = "text", extra = "") => `<label class="champ">${l}<input name="${n}" type="${t}" value="${esc(c[n] ?? "")}" autocomplete="off" ${extra}></label>`;
  const autres = [...P.data.clientes].filter(x => x.id !== f.id).sort((a, b) => nomDe(a).localeCompare(nomDe(b), "fr"));
  return `${entete(fermer)}
  <form class="pile" data-f="cliente" novalidate>
    <h1>${f.id ? "Modifier la fiche" : "Nouvelle cliente"}</h1>
    <div class="ligne">
      ${avatar({ ...c, photo }, 72)}
      <label class="btn clair petit" style="cursor:pointer">${photo ? "Changer la photo" : "Ajouter une photo"}
        <input type="file" accept="image/*" data-a="photo" hidden></label>
      ${photo ? `<button type="button" class="lien" data-a="retirer-photo">Retirer</button>` : ""}
    </div>
    <div class="deux">${champ("prenom", "Prénom")}${champ("nom", "Nom")}</div>
    ${champ("tel", "Téléphone", "tel")}${champ("email", "E-mail", "email")}
    ${champ("instagram", "Instagram", "text", 'placeholder="pseudo"')}
    ${champ("anniversaire", "Date de naissance", "date")}
    ${champ("boisson", "Boisson préférée", "text", 'placeholder="Thé vert, eau…"')}
    ${champ("aime", "Ce qu'elle aime", "text", 'placeholder="Rendu naturel, petits détails…"')}
    <div class="carte pile">
      <label class="champ">Allergies<input name="allergies" value="${esc(c.allergies)}" placeholder="Aucune connue, colle…" autocomplete="off"></label>
      <label class="case"><input type="checkbox" name="allergies_accord" ${c.allergies_accord ? "checked" : ""}>
        <span>La cliente est d'accord pour que je note ses allergies (donnée de santé : son accord est obligatoire).</span></label>
    </div>
    <label class="champ">Parrainée par<select name="parrain_id">${options([["", "Personne"], ...autres.map(x => [x.id, nomDe(x)])], c.parrain_id || "")}</select></label>
    ${f.id ? "" : `<label class="champ">Notes<textarea name="notes"></textarea></label>`}
    <div class="zone-err"></div>
    <button class="btn large" type="submit">Enregistrer</button>
  </form>`;
}

// Photo de la cliente : réduite à 320 px et compressée sur le téléphone avant l'envoi
function reduirePhoto(fichier) {
  return new Promise((ok, ko) => {
    const img = new Image(), url = URL.createObjectURL(fichier);
    img.onload = () => {
      const t = 320, k = Math.min(1, t / Math.max(img.width, img.height));
      const cv = document.createElement("canvas");
      const w = Math.round(img.width * k), h = Math.round(img.height * k), cote = Math.min(w, h);
      cv.width = cv.height = cote;
      cv.getContext("2d").drawImage(img, (w - cote) / 2 / k, (h - cote) / 2 / k, cote / k, cote / k, 0, 0, cote, cote);
      URL.revokeObjectURL(url); ok(cv.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error("Image illisible")); };
    img.src = url;
  });
}

// ---------- Sauvegarde (fichier JSON gardé sur le téléphone) ----------
const CLE_SAUVEGARDE = "tah-derniere-sauvegarde";
const derniereSauvegarde = () => { try { return localStorage.getItem(CLE_SAUVEGARDE); } catch (e) { return null; } };
const dateCourte = iso => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });
async function partagerFichier(blob, nom) {
  try {
    const fichier = new File([blob], nom, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [fichier] })) { await navigator.share({ files: [fichier] }); return true; }
  } catch (err) { if (err && err.name === "AbortError") return false; }
  const url = URL.createObjectURL(blob), l = document.createElement("a");
  l.href = url; l.download = nom; document.body.appendChild(l); l.click(); l.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return true;
}
async function sauvegarder() {
  const donnees = await API.toutCharger();
  const contenu = { appli: "tah-beauty-room", version: 1, faite_le: new Date().toISOString(), donnees };
  const nom = `tah-sauvegarde-${aujourdhui()}.json`;
  if (await partagerFichier(new Blob([JSON.stringify(contenu)], { type: "application/json" }), nom)) {
    try { localStorage.setItem(CLE_SAUVEGARDE, contenu.faite_le); } catch (e) {}
    toast("Sauvegarde prête"); dessiner();
  }
}
async function restaurerFichier(fichier) {
  let contenu;
  try { contenu = JSON.parse(await fichier.text()); } catch (e) { throw new Error("Ce fichier n'est pas une sauvegarde TAH."); }
  if (!contenu || contenu.appli !== "tah-beauty-room" || !contenu.donnees) throw new Error("Ce fichier n'est pas une sauvegarde TAH.");
  const bilan = (await API.restaurer(contenu.donnees)) || {};
  const total = Object.values(bilan).reduce((a, b) => a + (+b || 0), 0);
  await charger();
  toast(total ? `${total} élément${total > 1 ? "s" : ""} remis en place` : "Rien ne manquait : tout est déjà là");
}

// ---------- QR code vers la page de réservation (image PNG aux couleurs du salon) ----------
const QR_CACHE = {};
function imageQR(lien) {
  if (QR_CACHE[lien]) return QR_CACHE[lien];
  const qr = qrcode(0, "M"); qr.addData(lien); qr.make();
  const n = qr.getModuleCount(), L = 1000, H = 1200, cote = 760, m = cote / (n + 8), x0 = (L - cote) / 2, y0 = 110;
  const c = document.createElement("canvas"); c.width = L; c.height = H;
  const g = c.getContext("2d");
  g.fillStyle = "#ede3d3"; g.fillRect(0, 0, L, H);
  g.fillStyle = "#ffffff"; g.beginPath(); if (g.roundRect) g.roundRect(x0, y0, cote, cote, 40); else g.rect(x0, y0, cote, cote); g.fill();
  g.fillStyle = "#5a3522";
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) g.fillRect(Math.floor(x0 + (k + 4) * m), Math.floor(y0 + (r + 4) * m), Math.ceil(m), Math.ceil(m));
  g.textAlign = "center";
  g.font = '72px "Italiana", Georgia, serif'; g.fillText("TAH Beauty Room", L / 2, y0 + cote + 125);
  g.fillStyle = "#d43d31"; g.font = '42px "Quicksand", Arial, sans-serif'; g.fillText("Scannez pour réserver", L / 2, y0 + cote + 200);
  return (QR_CACHE[lien] = c.toDataURL("image/png"));
}

// ---------- Réglages ----------
function ongletReglages() {
  const d = P.data, r = d.reglages, auj = new Date().toISOString();
  const lien = new URL("./", location.href).href;
  const ch = (n, l, t = "text", extra = "") => `<label class="champ">${l}<input name="${n}" type="${t}" value="${esc(r[n])}" ${extra}></label>`;
  const zone = (n, l, ph = "") => `<label class="champ">${l}<textarea name="${n}" placeholder="${esc(ph)}">${esc(r[n])}</textarea></label>`;
  const fermetures = d.fermetures.filter(f => f.fin >= auj).sort((a, b) => (a.debut < b.debut ? -1 : 1));
  return `${entete(marque)}
  <div class="pile">
    <h1>Réglages</h1>
    <div class="carte pile">
      <span class="etiquette">Lien de réservation</span>
      <p class="doux">À mettre dans ta bio Instagram.</p>
      <input readonly value="${esc(lien)}" aria-label="Lien de réservation">
      <div class="ligne"><button class="btn petit" data-a="copier-lien">Copier</button>${navigator.share ? `<button class="btn petit clair" data-a="partager-lien">Partager</button>` : ""}</div>
    </div>

    <div class="carte pile" style="align-items:center">
      <span class="etiquette" style="align-self:flex-start">QR code de réservation</span>
      <p class="doux" style="align-self:flex-start">La cliente le scanne avec l'appareil photo de son téléphone et arrive directement sur ta page de réservation. À imprimer ou à poster en story.</p>
      <img class="qr" src="${imageQR(lien)}" alt="QR code vers la page de réservation" width="220" height="264" style="border-radius:14px">
      <button class="btn petit" data-a="enregistrer-qr">Enregistrer l'image</button>
    </div>

    <details class="reglage" ${P.ouvert === "profil" ? "open" : ""} data-section="profil"><summary>Mon profil</summary>
      <form class="pile" data-f="reglages">
        ${ch("prenom_pro", "Mon prénom (accueil et page de réservation)")}
        ${ch("email_pro", "E-mail où recevoir les nouvelles demandes", "email")}
        ${ch("nom_salon", "Nom du salon")}
        <button class="btn petit" type="submit">Enregistrer</button>
      </form>
    </details>

    <details class="reglage" ${P.ouvert === "fidelite" ? "open" : ""} data-section="fidelite"><summary>Fidélité</summary>
      <div class="pile">
        <p class="doux">Le niveau de chaque cliente se calcule tout seul d'après ses poses honorées (rendez-vous « Prestation faite »).</p>
        <div class="liste">${[...(d.fidelite || [])].sort((a, b) => a.poses_min - b.poses_min).map(n => `<div>
          <span><strong>${esc(n.nom)}</strong><br><span class="doux">Dès ${n.poses_min} pose${n.poses_min > 1 ? "s" : ""}${n.avantage ? " · " + esc(n.avantage) : ""}</span></span>
          <button class="lien" data-a="suppr-niveau" data-id="${esc(n.id)}">Supprimer</button></div>`).join("") || '<p class="doux" style="padding:12px 14px">Aucun niveau pour l\'instant.</p>'}</div>
        <form class="pile" data-f="niveau">
          <span class="etiquette">Ajouter un niveau</span>
          <div class="deux"><label class="champ">Nom<input name="nom" placeholder="Niveau 2" required></label>
            <label class="champ">Dès (poses)<input name="poses_min" type="number" min="0" step="1" inputmode="numeric" required></label></div>
          <label class="champ">Avantage (facultatif)<input name="avantage" placeholder="-5 € sur le remplissage"></label>
          <div class="zone-err"></div>
          <button class="btn petit" type="submit">Ajouter</button>
        </form>
      </div>
    </details>

    <details class="reglage" ${P.ouvert === "avis" ? "open" : ""} data-section="avis"><summary>Avis clients</summary>
      <div class="pile">
        <p class="doux">Affichés sur ta page de réservation. Recopie ici les gentils messages reçus (avec l'accord de la cliente).</p>
        <div class="liste">${(d.avis || []).map(x => `<div style="align-items:flex-start">
          <span>${etoiles(x.note)} <strong>${esc(x.prenom)}</strong>${x.visible ? "" : ' <span class="pastille annule">Masqué</span>'}<br><span class="doux">${esc(x.texte)}</span></span>
          <span class="pile" style="gap:0;align-items:flex-end"><button class="lien" data-a="avis-visible" data-id="${esc(x.id)}">${x.visible ? "Masquer" : "Afficher"}</button>
          <button class="lien" data-a="suppr-avis" data-id="${esc(x.id)}">Supprimer</button></span></div>`).join("") || '<p class="doux" style="padding:12px 14px">Pas encore d\'avis.</p>'}</div>
        <form class="pile" data-f="avis">
          <span class="etiquette">Ajouter un avis</span>
          <div class="deux"><label class="champ">Prénom<input name="prenom" placeholder="Camille D." required></label>
            <label class="champ">Note<select name="note">${options([5, 4, 3, 2, 1].map(n => [n, "★".repeat(n)]), 5)}</select></label></div>
          <label class="champ">Avis<textarea name="texte" placeholder="Ce qu'elle a dit…"></textarea></label>
          <label class="champ">Date<input name="le" type="date" value="${aujourdhui()}"></label>
          <div class="zone-err"></div>
          <button class="btn petit" type="submit">Ajouter</button>
        </form>
      </div>
    </details>

    <details class="reglage" ${P.ouvert === "prestations" ? "open" : ""} data-section="prestations"><summary>Prestations</summary>
      <div class="pile">
        <div class="liste">${d.prestations.sort((a, b) => a.ordre - b.ordre || a.id - b.id).map(p => `<button data-a="modifier-presta" data-id="${esc(p.id)}">
          <span><strong>${esc(p.nom)}</strong>${p.actif ? "" : ' <span class="pastille annule">Cachée</span>'}<br>
          <span class="doux">${duree(p.duree_min)} · ${p.acompte ? "acompte " + euros(p.acompte_montant) : "sans acompte"}</span></span>
          <span class="prix">${euros(p.prix)}</span></button>`).join("")}</div>
        <button class="btn clair large" data-a="nouvelle-presta">${ICONES.plus.replace("<svg", '<svg width="20"')} Ajouter une prestation</button>
      </div>
    </details>

    <details class="reglage" ${P.ouvert === "horaires" ? "open" : ""} data-section="horaires"><summary>Horaires</summary>
      <div class="pile">
        <div class="liste">${[1, 2, 3, 4, 5, 6, 7].map(j => {
          const pl = d.horaires.filter(h => h.jour === j).sort((a, b) => (a.debut < b.debut ? -1 : 1));
          return `<div><strong>${JOURS[j]}</strong><span class="ligne" style="flex-wrap:wrap;justify-content:flex-end">${pl.length ? pl.map(h => `
            <span class="pastille avenir">${h.debut.slice(0, 5).replace(":", "h")} – ${h.fin.slice(0, 5).replace(":", "h")}
            <button class="lien" data-a="suppr-horaire" data-id="${esc(h.id)}" aria-label="Supprimer ${JOURS[j]} ${h.debut.slice(0, 5)}" style="padding:0 0 0 6px;text-decoration:none">✕</button></span>`).join("") : '<span class="doux">Fermé</span>'}</span></div>`;
        }).join("")}</div>
        <form class="pile" data-f="horaire">
          <span class="etiquette">Ajouter une plage</span>
          <label class="champ">Jour<select name="jour">${options(JOURS.slice(1).map((n, i) => [i + 1, n]), 1)}</select></label>
          <div class="deux"><label class="champ">De<input name="debut" type="time" value="09:30" required></label><label class="champ">À<input name="fin" type="time" value="19:00" required></label></div>
          <div class="zone-err"></div>
          <button class="btn petit" type="submit">Ajouter</button>
        </form>
      </div>
    </details>

    <details class="reglage" ${P.ouvert === "fermetures" ? "open" : ""} data-section="fermetures"><summary>Fermetures & congés</summary>
      <div class="pile">
        ${fermetures.length ? `<div class="liste">${fermetures.map(f => `<div><span><strong>${esc(f.motif || "Fermé")}</strong><br>
          <span class="doux">${ymd(f.debut) === ymd(new Date(+new Date(f.fin) - 1)) ? maj(jourLong(ymd(f.debut))) : "Du " + jourLong(ymd(f.debut)) + " au " + jourLong(ymd(new Date(+new Date(f.fin) - 1)))}${hm(f.debut) !== "00:00" || hm(f.fin) !== "00:00" ? ` · ${heure(f.debut)} – ${heure(f.fin)}` : ""}</span></span>
          <button class="lien" data-a="suppr-fermeture" data-id="${esc(f.id)}">Supprimer</button></div>`).join("")}</div>` : `<p class="doux">Aucune fermeture prévue.</p>`}
        <form class="pile" data-f="fermeture">
          <span class="etiquette">Ajouter une fermeture</span>
          <div class="deux"><label class="champ">Du<input name="du" type="date" required></label><label class="champ">Au (inclus)<input name="au" type="date"></label></div>
          <div class="deux"><label class="champ">De (facultatif)<input name="de" type="time"></label><label class="champ">À (facultatif)<input name="a" type="time"></label></div>
          <p class="doux petit">Sans heures = journées entières.</p>
          <label class="champ">Motif (pour toi)<input name="motif" placeholder="Vacances, rendez-vous perso…"></label>
          <div class="zone-err"></div>
          <button class="btn petit" type="submit">Ajouter</button>
        </form>
      </div>
    </details>

    <details class="reglage" ${P.ouvert === "acompte" ? "open" : ""} data-section="acompte"><summary>Acompte & annulation</summary>
      <form class="pile" data-f="reglages">
        ${zone("paiement_acompte", "Comment payer l'acompte (montré après la réservation)", "Wero ou Lydia au 06…, ou virement IBAN…")}
        ${ch("delai_acompte_heures", "Délai pour verser l'acompte (heures)", "number", 'min="1"')}
        ${zone("regle_annulation", "Règle d'annulation", "L'acompte est conservé si…")}
        <button class="btn petit" type="submit">Enregistrer</button>
      </form>
    </details>

    <details class="reglage" ${P.ouvert === "page" ? "open" : ""} data-section="page"><summary>Page de réservation</summary>
      <form class="pile" data-f="reglages">
        ${zone("accueil", "Texte d'accueil")}
        ${zone("conseils", "Conseils avant rendez-vous (un par ligne)")}
        ${zone("mentions", "Mentions légales (ton nom, statut, SIRET, contact)", "Prénom Nom, micro-entreprise, SIRET …, contact : …")}
        <div class="deux">${ch("pas_minutes", "Un créneau toutes les (min)", "number", 'min="5" max="120"')}${ch("battement_minutes", "Pause entre 2 RDV (min)", "number", 'min="0" max="120"')}</div>
        <div class="deux">${ch("delai_min_heures", "Réserver au moins (h) avant", "number", 'min="0"')}${ch("horizon_jours", "Au plus (jours) à l'avance", "number", 'min="1" max="365"')}</div>
        <button class="btn petit" type="submit">Enregistrer</button>
      </form>
    </details>

    <details class="reglage" ${P.ouvert === "adresse" ? "open" : ""} data-section="adresse"><summary>Adresse (privée)</summary>
      <form class="pile" data-f="reglages">
        <p class="doux">Jamais affichée sur la page publique. Elle est ajoutée aux messages de confirmation que tu envoies.</p>
        ${zone("adresse", "Adresse")}
        ${zone("infos_acces", "Infos d'accès", "Code, étage, interphone, stationnement…")}
        <button class="btn petit" type="submit">Enregistrer</button>
      </form>
    </details>

    <div class="carte pile">
      <span class="etiquette">Sauvegarde</span>
      <p class="doux">Garde une copie de tes clientes, rendez-vous et encaissements dans Fichiers (ou iCloud Drive). Fais-en une par mois. ${derniereSauvegarde() ? "Dernière sauvegarde : " + esc(dateCourte(derniereSauvegarde())) + "." : "Aucune sauvegarde pour l'instant."}</p>
      <button class="btn petit" data-a="sauvegarder">Sauvegarder mes données</button>
      <label class="lien" style="align-self:flex-start">Restaurer une sauvegarde
        <input type="file" accept=".json,application/json" data-a="restaurer" hidden></label>
      <p class="doux petit">La restauration remet ce qui a été supprimé par erreur. Elle n'efface rien et ne change pas ce qui existe déjà.</p>
    </div>

    <div class="carte pile">
      <span class="etiquette">Compte</span>
      <p class="doux">${esc(API.email() || "")}</p>
      <button class="btn clair petit" data-a="deconnexion">Se déconnecter</button>
      ${DEMO_MODE ? `<button class="lien" data-a="reinit-demo">Remettre la démo à zéro</button>` : ""}
    </div>
  </div>`;
}

function feuilleFormPresta(f) {
  const p = f.id ? P.data.prestations.find(x => String(x.id) === String(f.id))
    : { nom: "", description: "", prix: "", duree_min: 60, acompte: false, acompte_montant: 0, actif: true, ordre: P.data.prestations.length + 1 };
  return `${entete(fermer)}
  <form class="pile" data-f="presta" novalidate>
    <h1>${f.id ? "Modifier la prestation" : "Nouvelle prestation"}</h1>
    <label class="champ">Nom<input name="nom" value="${esc(p.nom)}" required></label>
    <label class="champ">Description (facultatif)<textarea name="description">${esc(p.description)}</textarea></label>
    <div class="pile photo-zone" style="gap:8px">${photoPrestaHtml(f.photo !== undefined ? f.photo : p.photo || "")}</div>
    <div class="deux"><label class="champ">Prix (€)<input name="prix" type="number" min="0" step="0.01" inputmode="decimal" value="${esc(p.prix)}" required></label>
      <label class="champ">Durée (min)<input name="duree_min" type="number" min="5" step="5" inputmode="numeric" value="${esc(p.duree_min)}" required></label></div>
    <label class="interrupteur carte"><span>Demander un acompte</span><input type="checkbox" name="acompte" ${p.acompte ? "checked" : ""}></label>
    <label class="champ">Montant de l'acompte (€)<input name="acompte_montant" type="number" min="0" step="0.01" inputmode="decimal" value="${esc(p.acompte_montant)}"></label>
    <label class="interrupteur carte"><span>Proposée sur la page de réservation</span><input type="checkbox" name="actif" ${p.actif ? "checked" : ""}></label>
    <label class="champ">Ordre d'affichage<input name="ordre" type="number" step="1" value="${esc(p.ordre)}"></label>
    <div class="zone-err"></div>
    <button class="btn large" type="submit">Enregistrer</button>
    ${f.id ? `<button type="button" class="btn danger ${armé("suppr-presta") ? "confirmer" : ""}" data-a="supprimer-presta">${armé("suppr-presta") ? "Appuie encore pour supprimer" : "Supprimer la prestation"}</button>
      <p class="doux petit">Astuce : pour la retirer de la page sans la supprimer, décoche « Proposée sur la page ».</p>` : ""}
  </form>`;
}

// ---------- Dessin général ----------
function dessiner() {
  const bandeau = DEMO_MODE ? `<div class="demo">Mode démo : données inventées, gardées sur ce téléphone</div>` : "";
  if (!API.connecte()) { feuilleEl.hidden = true; app.innerHTML = bandeau + ecranConnexion(); return; }
  if (!P.data) {
    feuilleEl.hidden = true;
    app.innerHTML = bandeau + entete(marque) + (P.erreur
      ? `<div class="pile"><div class="err">${esc(P.erreur)}</div><button class="btn large" data-a="recharger">Réessayer</button>
         <button class="lien" data-a="deconnexion">Se déconnecter</button></div>`
      : `<p class="vide">Chargement…</p>`);
    return;
  }
  if (!P.data.reglages) {
    app.innerHTML = bandeau + entete(marque) + `<div class="pile"><div class="err">Ce compte n'a pas accès à l'espace pro.</div>
      <button class="btn large" data-a="deconnexion">Se déconnecter</button></div>`;
    return;
  }
  const contenu = { accueil: ongletAccueil, agenda: ongletAgenda, chiffres: ongletChiffres, clientes: ongletClientes, reglages: ongletReglages }[P.onglet]();
  const onglet = (o, t, i) => `<button data-a="onglet" data-o="${o}" class="${P.onglet === o ? "actif" : ""}" ${P.onglet === o ? 'aria-current="page"' : ""}>${ICONES[i]}${t}</button>`;
  app.innerHTML = bandeau + (P.erreur ? `<div class="err" style="margin-top:10px">${esc(P.erreur)}</div>` : "") + contenu +
    `<nav class="onglets">${onglet("accueil", "Accueil", "accueil")}${onglet("agenda", "Agenda", "agenda")}${onglet("clientes", "Clientes", "clientes")}${onglet("chiffres", "Chiffres", "chiffres")}${onglet("reglages", "Réglages", "reglages")}</nav>`;

  const f = P.feuille;
  let html = "";
  if (f && f.type === "rdv" && rdvDe(f.id)) html = feuilleRdv(rdvDe(f.id));
  else if (f && f.type === "form-rdv") html = feuilleFormRdv(f);
  else if (f && f.type === "cliente" && cliente(f.id)) html = feuilleCliente(cliente(f.id));
  else if (f && f.type === "form-cliente") html = feuilleFormCliente(f);
  else if (f && f.type === "form-presta") html = feuilleFormPresta(f);
  else if (f && f.type === "form-creneau") html = feuilleFormCreneau(f);
  else P.feuille = null;
  const avant = feuilleEl.hidden ? null : feuilleEl.scrollTop;
  feuilleEl.innerHTML = html ? `<div>${html}</div>` : "";
  feuilleEl.hidden = !html;
  document.body.style.overflow = html ? "hidden" : "";
  if (html && avant !== null && P.feuilleCle === JSON.stringify(f)) feuilleEl.scrollTop = avant;
  P.feuilleCle = JSON.stringify(f);
}

// Ouvrir un écran par-dessus, en gardant le précédent pour le bouton Retour
const pile = [];
function ouvrir(f) { if (P.feuille) pile.push(P.feuille); P.feuille = f; P.armer = null; P.forcer = null; P.mapEdit = null; dessiner(); feuilleEl.scrollTop = 0; }
function retour() { P.feuille = pile.pop() || null; P.armer = null; P.forcer = null; P.mapEdit = null; dessiner(); }

// ---------- Actions ----------
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-a]");
  if (!b || b.disabled || !(app.contains(b) || feuilleEl.contains(b))) return;
  const a = b.dataset.a, id = b.dataset.id, f = P.feuille;
  if (["basculer", "choix-cliente", "choix-presta", "recherche", "photo", "photo-presta", "zone"].includes(a)) return;   // gérés par « change » / « input »
  if (a === "recharger") charger();
  else if (a === "deconnexion") { await API.deconnexion(); P.data = null; P.feuille = null; pile.length = 0; dessiner(); }
  else if (a === "reinit-demo") { API.reinitialiser(); charger(); }
  else if (a === "onglet") { P.onglet = b.dataset.o; P.feuille = null; pile.length = 0; dessiner(); window.scrollTo(0, 0); }
  else if (a === "vue") { P.vue = b.dataset.v; dessiner(); }
  else if (a === "decaler") { P.jour = ajouterJours(P.jour, +b.dataset.n); dessiner(); }
  else if (a === "aujourdhui") { P.jour = aujourdhui(); dessiner(); }
  else if (a === "periode") { P.periode = b.dataset.v; dessiner(); }
  else if (a === "decaler-periode") { decalerPeriode(+b.dataset.n); dessiner(); }
  else if (a === "accepter") await modifierRdv(f.id, { statut: "a_venir" }, "Demande acceptée ✓");
  else if (a === "refuser") { if (!armé("refuser")) return armer("refuser"); P.armer = null; await modifierRdv(f.id, { statut: "annule" }, "Demande refusée"); }
  else if (a === "editer-mapping") {
    const r = rdvDe(f.id);
    const avant = P.data.rdv.filter(x => x.cliente_id && x.cliente_id === r.cliente_id && x.id !== r.id && x.diametre).sort((x, y) => (x.debut < y.debut ? 1 : -1))[0];
    P.mapEdit = { id: r.id, zones: zonesProposees(r).map(z => ({ ...z })), diametre: r.diametre || (avant ? avant.diametre : "") };
    dessiner();
  }
  else if (a === "annuler-mapping") { P.mapEdit = null; dessiner(); }
  else if (a === "zone-plus" || a === "zone-moins") {
    const form = b.form; P.mapEdit.zones = lireZones(form); P.mapEdit.diametre = form.diametre.value;
    if (a === "zone-plus") P.mapEdit.zones.push({ ...P.mapEdit.zones[P.mapEdit.zones.length - 1] });
    else P.mapEdit.zones.pop();
    dessiner();
  }
  else if (a === "suppr-niveau") {
    try { await API.supprimer("fidelite", id); P.data.fidelite = P.data.fidelite.filter(x => String(x.id) !== String(id)); toast("Niveau supprimé"); }
    catch (err) { toast("Pas supprimé : " + err.message); }
    dessiner();
  }
  else if (a === "retirer-photo") { f.photo = ""; majAvatarFormulaire(); }
  else if (a === "fermer") retour();
  else if (a === "ouvrir-rdv") ouvrir({ type: "rdv", id });
  else if (a === "ouvrir-cliente") ouvrir({ type: "cliente", id });
  else if (a === "nouveau-rdv") ouvrir({ type: "form-rdv", clienteId: b.dataset.cliente || "", jour: P.onglet === "agenda" ? (P.vue === "jour" ? P.jour : aujourdhui()) : aujourdhui() });
  else if (a === "modifier-rdv") ouvrir({ type: "form-rdv", id: f.id });
  else if (a === "nouvelle-cliente") ouvrir({ type: "form-cliente" });
  else if (a === "modifier-cliente") ouvrir({ type: "form-cliente", id: f.id });
  else if (a === "nouvelle-presta") ouvrir({ type: "form-presta" });
  else if (a === "modifier-presta") ouvrir({ type: "form-presta", id });
  else if (a === "statut") {
    const r = rdvDe(f.id);
    await modifierRdv(r.id, { statut: b.dataset.s }, b.dataset.s === "fait" ? "Prestation faite ✓" : "Rendez-vous remis à venir");
    if (b.dataset.s === "fait" && !rdvDe(f.id).solde_recu && paiement(rdvDe(f.id)).reste > 0) toast("Prestation faite ✓ · pense à cocher le paiement");
  }
  else if (a === "annuler-rdv") { if (!armé("annuler-rdv")) return armer("annuler-rdv"); P.armer = null; await modifierRdv(f.id, { statut: "annule" }, "Rendez-vous annulé"); }
  else if (a === "supprimer-rdv") {
    if (!armé("suppr-rdv")) return armer("suppr-rdv");
    try { await API.supprimer("rdv", f.id); P.data.rdv = P.data.rdv.filter(r => r.id !== f.id); P.armer = null; toast("Rendez-vous supprimé"); retour(); }
    catch (err) { toast("Pas supprimé : " + err.message); }
  }
  else if (a === "supprimer-cliente") {
    if (!armé("suppr-cliente")) return armer("suppr-cliente");
    try {
      await API.supprimer("clientes", f.id);
      P.data.clientes = P.data.clientes.filter(c => c.id !== f.id);
      P.data.rdv.forEach(r => { if (r.cliente_id === f.id) r.cliente_id = null; });
      P.armer = null; toast("Cliente supprimée"); retour();
    } catch (err) { toast("Pas supprimée : " + err.message); }
  }
  else if (a === "supprimer-presta") {
    if (!armé("suppr-presta")) return armer("suppr-presta");
    try {
      await API.supprimer("prestations", f.id);
      P.data.prestations = P.data.prestations.filter(p => String(p.id) !== String(f.id));
      P.data.rdv.forEach(r => { if (String(r.prestation_id) === String(f.id)) r.prestation_id = null; });
      P.armer = null; toast("Prestation supprimée"); retour();
    } catch (err) { toast("Pas supprimée : " + err.message); }
  }
  else if (a === "bloquer" || a === "ouvrir-creneau") ouvrir({ type: "form-creneau", mode: a === "bloquer" ? "bloquer" : "ouvrir", jour: P.jour < aujourdhui() ? aujourdhui() : P.jour });
  else if (a === "avis-visible") {
    const x = P.data.avis.find(y => String(y.id) === id);
    try { remplacer("avis", await API.modifier("avis", id, { visible: !x.visible })); toast(x.visible ? "Avis masqué" : "Avis affiché"); } catch (err) { toast("Pas enregistré : " + err.message); }
    dessiner();
  }
  else if (a === "retirer-photo-presta") { f.photo = ""; majPhotoPresta(); }
  else if (a === "suppr-horaire" || a === "suppr-fermeture" || a === "suppr-ouverture" || a === "suppr-avis") {
    const table = { "suppr-horaire": "horaires", "suppr-fermeture": "fermetures", "suppr-ouverture": "ouvertures", "suppr-avis": "avis" }[a];
    try { await API.supprimer(table, id); P.data[table] = P.data[table].filter(x => String(x.id) !== String(id)); toast("Supprimé"); }
    catch (err) { toast("Pas supprimé : " + err.message); }
    dessiner();
  }
  else if (a === "copier-lien") {
    const lien = new URL("./", location.href).href;
    try { await navigator.clipboard.writeText(lien); toast("Lien copié"); } catch (err) { toast(lien); }
  }
  else if (a === "sauvegarder") { try { await sauvegarder(); } catch (err) { toast("Sauvegarde impossible : " + err.message); } }
  else if (a === "enregistrer-qr") {
    const url = imageQR(new URL("./", location.href).href);
    await partagerFichier(await (await fetch(url)).blob(), "qr-tah-beauty-room.png");
  }
  else if (a === "partager-lien") { try { await navigator.share({ title: "Réserver chez TAH Beauty Room", url: new URL("./", location.href).href }); } catch (err) {} }
});

// Garder la section de Réglages ouverte après un enregistrement
document.addEventListener("toggle", e => {
  if (e.target.matches && e.target.matches("details.reglage")) { if (e.target.open) P.ouvert = e.target.dataset.section; else if (P.ouvert === e.target.dataset.section) P.ouvert = null; }
}, true);

document.addEventListener("change", async e => {
  const t = e.target, f = P.feuille;
  if (t.dataset.a === "basculer") {
    const champ = t.dataset.champ;
    await modifierRdv(f.id, { [champ]: t.checked, [champ + "_le"]: t.checked ? aujourdhui() : null }, t.checked ? "Paiement noté ✓" : "Paiement retiré");
  } else if (t.dataset.a === "photo" && t.files && t.files[0]) {
    try { f.photo = await reduirePhoto(t.files[0]); majAvatarFormulaire(); } catch (err) { toast(err.message); }
  } else if (t.dataset.a === "photo-presta" && t.files && t.files[0]) {
    try { f.photo = await reduireImage(t.files[0], 640, 480); majPhotoPresta(); } catch (err) { toast(err.message); }
  } else if (t.dataset.a === "restaurer" && t.files && t.files[0]) {
    try { await restaurerFichier(t.files[0]); } catch (err) { toast("Restauration impossible : " + err.message); }
    t.value = "";
  } else if (t.dataset.a === "zone") {
    P.mapEdit.zones = lireZones(t.form);
    t.form.querySelector("svg").outerHTML = dessinOeil(P.mapEdit.zones);
  } else if (t.dataset.maj) {
    await modifierRdv(f.id, { [t.dataset.maj]: t.value || (t.type === "date" ? null : "") }, "Enregistré");
  } else if (t.dataset.a === "choix-cliente") {
    t.form.querySelector(".nouvelle-cliente").hidden = t.value !== "nouvelle";
  } else if (t.dataset.a === "choix-presta") {
    const p = P.data.prestations.find(x => String(x.id) === t.value), fm = t.form;
    if (p) { fm.duree_min.value = p.duree_min; fm.prix.value = p.prix; fm.acompte.value = p.acompte ? Math.min(p.acompte_montant, p.prix) : 0; }
  }
});

function majPhotoPresta() {
  const zone = feuilleEl.querySelector(".photo-zone");
  zone.innerHTML = photoPrestaHtml(P.feuille.photo);
}
const photoPrestaHtml = photo => `${photo ? `<img src="${esc(photo)}" alt="" class="photo-presta grande">` : ""}
  <div class="ligne"><label class="btn clair petit" style="cursor:pointer">${photo ? "Changer la photo" : "Ajouter une photo"}<input type="file" accept="image/*" data-a="photo-presta" hidden></label>
  ${photo ? `<button type="button" class="lien" data-a="retirer-photo-presta">Retirer</button>` : ""}</div>`;

// Met à jour la photo affichée dans le formulaire cliente, sans effacer ce qui est déjà tapé
function majAvatarFormulaire() {
  const f = P.feuille, c = f.id ? cliente(f.id) : CLIENTE_VIDE;
  const form = feuilleEl.querySelector("form[data-f=cliente]");
  const prenom = form.prenom.value, nom = form.nom.value;
  form.querySelector(".avatar").outerHTML = avatar({ ...c, prenom, nom, photo: f.photo }, 72);
  const retirer = form.querySelector("[data-a=retirer-photo]");
  if (retirer) retirer.hidden = !f.photo;
  else if (f.photo) form.querySelector("label.btn").insertAdjacentHTML("afterend", `<button type="button" class="lien" data-a="retirer-photo">Retirer</button>`);
}

document.addEventListener("input", e => {
  if (e.target.dataset.a === "recherche") { P.recherche = e.target.value; document.getElementById("liste-clientes").innerHTML = listeClientes(); }
});

document.addEventListener("submit", async e => {
  const form = e.target, type = form.dataset.f;
  if (!type) return;
  e.preventDefault();
  const v = Object.fromEntries(new FormData(form)), f = P.feuille;
  const erreur = t => { const z = form.querySelector(".zone-err"); if (z) z.innerHTML = `<div class="err" role="alert">${esc(t)}</div>`; else toast(t); };
  const bouton = form.querySelector("[type=submit]");
  const essai = async (fn, ok) => {
    if (bouton) bouton.disabled = true;
    try { await fn(); if (ok) toast(ok); dessiner(); }
    catch (err) { if (bouton) bouton.disabled = false; erreur("Pas enregistré : " + err.message); }
  };

  if (type === "connexion") {
    if (bouton) bouton.disabled = true;
    try { await API.connexion(v.email.trim(), v.mdp); await charger(); }
    catch (err) { if (bouton) bouton.disabled = false; erreur(err.message); }
  }
  else if (type === "rdv") enregistrerRdv(form);
  else if (type === "note") essai(async () => remplacer("rdv", await API.modifier("rdv", f.id, { note: v.note })), "Note enregistrée");
  else if (type === "notes-cliente") essai(async () => remplacer("clientes", await API.modifier("clientes", f.id, { notes: v.notes })), "Notes enregistrées");
  else if (type === "cliente") {
    if (!v.prenom.trim()) return erreur("Indique au moins le prénom.");
    const accord = !!v.allergies_accord;
    const ligne = { prenom: v.prenom.trim(), nom: v.nom.trim(), tel: v.tel.replace(/[^0-9+]/g, ""), email: v.email.trim().toLowerCase(),
      instagram: v.instagram.trim().replace(/^@/, ""), anniversaire: v.anniversaire || null, boisson: v.boisson.trim(), aime: v.aime.trim(),
      allergies: accord ? v.allergies.trim() : "", allergies_accord: accord, parrain_id: v.parrain_id || null };
    if (!accord && v.allergies.trim()) return erreur("Pour noter des allergies, coche l'accord de la cliente (RGPD).");
    if (f.photo !== undefined) ligne.photo = f.photo;
    essai(async () => {
      if (f.id) remplacer("clientes", await API.modifier("clientes", f.id, ligne));
      else { const c = await API.ajouter("clientes", { ...ligne, notes: v.notes || "" }); remplacer("clientes", c); pile.length = 0; P.feuille = { type: "cliente", id: c.id }; return; }
      P.feuille = pile.pop() || null;
    }, "Fiche enregistrée");
  }
  else if (type === "mapping") {
    const zones = lireZones(form), diametre = v.diametre.trim();
    essai(async () => { remplacer("rdv", await API.modifier("rdv", f.id, { mapping: zones, diametre })); P.mapEdit = null; }, "Schéma enregistré");
  }
  else if (type === "creneau") {
    if (!v.jour) return erreur("Indique le jour.");
    if (f.mode === "ouvrir") {
      if (!v.de || !v.a || v.a <= v.de) return erreur("L'heure de fin doit être après l'heure de début.");
      const ligne = { debut: dateParis(v.jour, v.de).toISOString(), fin: dateParis(v.jour, v.a).toISOString() };
      return essai(async () => { remplacer("ouvertures", await API.ajouter("ouvertures", ligne)); P.jour = v.jour; P.vue = "jour"; P.feuille = pile.pop() || null; }, "Créneau ouvert");
    }
    if ((v.de && !v.a) || (!v.de && v.a)) return erreur("Indique les deux heures, ou aucune pour toute la journée.");
    if (v.de && v.a <= v.de) return erreur("L'heure de fin doit être après l'heure de début.");
    const debut = dateParis(v.jour, v.de || "00:00"), fin = v.a ? dateParis(v.jour, v.a) : dateParis(ajouterJours(v.jour, 1), "00:00");
    return essai(async () => {
      remplacer("fermetures", await API.ajouter("fermetures", { debut: debut.toISOString(), fin: fin.toISOString(), motif: (v.motif || "").trim() }));
      P.jour = v.jour; P.vue = "jour"; P.feuille = pile.pop() || null;
    }, "Créneau bloqué");
  }
  else if (type === "avis") {
    if (!v.prenom.trim()) return erreur("Indique le prénom de la cliente.");
    const ligne = { prenom: v.prenom.trim(), note: +v.note, texte: v.texte.trim(), le: v.le || aujourdhui(), visible: true };
    essai(async () => remplacer("avis", await API.ajouter("avis", ligne)), "Avis ajouté");
  }
  else if (type === "niveau") {
    const n = Math.round(+v.poses_min);
    if (!v.nom.trim()) return erreur("Indique le nom du niveau.");
    if (v.poses_min === "" || !(n >= 0)) return erreur("Indique le nombre de poses.");
    if (P.data.fidelite.some(x => x.poses_min === n)) return erreur("Un niveau existe déjà pour ce nombre de poses.");
    essai(async () => remplacer("fidelite", await API.ajouter("fidelite", { nom: v.nom.trim(), poses_min: n, avantage: v.avantage.trim() })), "Niveau ajouté");
  }
  else if (type === "presta") {
    const ligne = { nom: v.nom.trim(), description: v.description.trim(), prix: +v.prix, duree_min: Math.round(+v.duree_min),
      acompte: !!v.acompte, acompte_montant: +v.acompte_montant || 0, actif: !!v.actif, ordre: Math.round(+v.ordre) || 0 };
    if (f.photo !== undefined) ligne.photo = f.photo;
    if (!ligne.nom) return erreur("Indique le nom de la prestation.");
    if (v.prix === "" || !(ligne.prix >= 0)) return erreur("Indique le prix.");
    if (!(ligne.duree_min >= 5)) return erreur("La durée doit faire au moins 5 minutes.");
    if (ligne.acompte && !(ligne.acompte_montant > 0)) return erreur("Indique le montant de l'acompte (ou décoche « Demander un acompte »).");
    if (ligne.acompte_montant > ligne.prix) return erreur("L'acompte ne peut pas dépasser le prix.");
    essai(async () => {
      remplacer("prestations", f.id ? await API.modifier("prestations", f.id, ligne) : await API.ajouter("prestations", ligne));
      P.feuille = pile.pop() || null;
    }, "Prestation enregistrée");
  }
  else if (type === "horaire") {
    if (!v.debut || !v.fin || v.fin <= v.debut) return erreur("L'heure de fin doit être après l'heure de début.");
    const jour = +v.jour;
    if (P.data.horaires.some(h => h.jour === jour && h.debut.slice(0, 5) < v.fin && h.fin.slice(0, 5) > v.debut)) return erreur("Cette plage chevauche une plage existante.");
    essai(async () => remplacer("horaires", await API.ajouter("horaires", { jour, debut: v.debut + ":00", fin: v.fin + ":00" })), "Plage ajoutée");
  }
  else if (type === "fermeture") {
    if (!v.du) return erreur("Indique la date.");
    const au = v.au || v.du;
    if (au < v.du) return erreur("La date de fin doit être après la date de début.");
    const debut = dateParis(v.du, v.de || "00:00"), fin = v.a ? dateParis(au, v.a) : dateParis(ajouterJours(au, 1), "00:00");
    if (fin <= debut) return erreur("L'heure de fin doit être après l'heure de début.");
    const pris = P.data.rdv.filter(r => r.statut !== "annule" && new Date(r.debut) < fin && new Date(r.fin) > debut);
    essai(async () => {
      remplacer("fermetures", await API.ajouter("fermetures", { debut: debut.toISOString(), fin: fin.toISOString(), motif: v.motif.trim() }));
      if (pris.length) setTimeout(() => toast(`Attention : ${pris.length} RDV déjà prévu${pris.length > 1 ? "s" : ""} pendant cette fermeture`), 3100);
    }, "Fermeture ajoutée");
  }
  else if (type === "reglages") {
    const modif = {};
    for (const [k, val] of Object.entries(v)) modif[k] = /^(pas|battement|delai|horizon)_/.test(k) ? Math.round(+val) : val.trim();
    essai(async () => { P.data.reglages = await API.modifier("reglages", 1, modif); }, "Réglages enregistrés");
  }
});

// Bouton « retour » du téléphone : ferme l'écran ouvert au lieu de quitter l'appli
history.replaceState({ base: true }, "");
window.addEventListener("popstate", () => { if (P.feuille) { retour(); if (P.feuille) history.pushState({}, ""); } });
const ouvrirAvant = ouvrir;
ouvrir = function (f) { if (!P.feuille) history.pushState({}, ""); ouvrirAvant(f); };

// Service worker : l'espace pro s'installe sur l'écran d'accueil et s'ouvre même avec un réseau faible
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

if (API.connecte()) charger(); else dessiner();
