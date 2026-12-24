// Page cadeau : on ouvre la boîte, on pose 9 bouquets de cils, l'œil s'ouvre et l'appli se dévoile.
// Rien n'est envoyé nulle part. Seules l'étape en cours et les cases cochées sont gardées sur le téléphone.
"use strict";
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const CALME = matchMedia("(prefers-reduced-motion: reduce)").matches;
const attendre = ms => new Promise(r => setTimeout(r, ms));
const vibrer = v => { try { navigator.vibrate && navigator.vibrate(v); } catch (e) {} };

// ---------- Ce qu'on retient ----------
const CLE = "tah-cadeau";
let memo = { scene: "", coches: {} };
try { memo = { ...memo, ...JSON.parse(localStorage.getItem(CLE) || "{}") }; } catch (e) {}
const retenir = () => { try { localStorage.setItem(CLE, JSON.stringify(memo)); } catch (e) {} };

// ---------- Les scènes ----------
const SUITE = ["appli", "installer", "comptes"];   // celles qui ont une adresse (#appli…), pour le bouton retour du téléphone
function montrer(nom, eclore) {
  $$(".scene").forEach(s => { s.hidden = s.id !== "s-" + nom; s.classList.remove("eclore"); });
  document.body.dataset.scene = nom;
  $('meta[name="theme-color"]').content = nom === "cadeau" ? "#213d22" : "#ede3d3";
  if (nom !== "jeu") jeu.stop();
  if (SUITE.includes(nom)) { memo.scene = nom; retenir(); }
  scrollTo(0, 0);
  const s = $("#s-" + nom);
  if (eclore && !CALME) {
    s.style.setProperty("--cx", eclore.x + "px"); s.style.setProperty("--cy", eclore.y + "px");
    s.classList.add("eclore");
    setTimeout(() => s.classList.remove("eclore"), 950);
  }
  s.querySelector("h1").focus({ preventScroll: true });
}
let ouverture = null;   // d'où l'appli éclot (la pupille), une seule fois
function selonAdresse() {
  const nom = location.hash.slice(1);
  if (SUITE.includes(nom)) { montrer(nom, ouverture); ouverture = null; }
  else montrer("cadeau");
}
addEventListener("hashchange", selonAdresse);

function petales(x, y, n = 26) {
  if (CALME) return;
  const couleurs = ["#e0483b", "#d43d31", "#e6c77a", "#f3b6a8", "#f6efe4"];
  for (let k = 0; k < n; k++) {
    const p = document.createElement("i"), a = Math.PI * (1 + Math.random()), f = 90 + Math.random() * 190;
    p.style.cssText = `left:${x}px;top:${y}px;background:${couleurs[k % couleurs.length]};--x:${Math.cos(a) * f}px;--y:${Math.sin(a) * f}px;--r:${Math.random() * 900 - 450}deg;--d:${1.6 + Math.random() * 1.3}s`;
    p.addEventListener("animationend", () => p.remove());
    $("#petales").append(p);
  }
}
const centre = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };

// ---------- 1. Le cadeau ----------
$("#noeud").innerHTML = [0, 72, 144, 216, 288].map(a => `<ellipse cy="-15" rx="10.5" ry="15" transform="rotate(${a})" fill="#f6efe4"/>`).join("") + '<circle r="5" fill="#d43d31"/>';
$("#boite").addEventListener("click", async () => {
  const b = $("#boite");
  if (b.classList.contains("ouvert")) return;
  b.classList.add("ouvert"); vibrer([20, 40, 60]);
  const c = centre(b); petales(c.x, c.y);
  await attendre(CALME ? 200 : 1100);
  b.classList.remove("ouvert");
  if (location.hash) return;
  montrer("jeu"); jeu.demarrer();
});

// ---------- 2. Le jeu ----------
// L'œil est fermé pendant la pose, comme en vrai. ouvert = 0 (fermé) à 1 (ouvert).
const jeu = (() => {
  const MM = [8, 9, 10, 11, 12, 11, 10, 9, 8];                 // longueurs du mapping
  const PLACES = MM.map((_, k) => 0.1 + k * 0.1);              // position le long de la paupière
  const ORDRE = [4, 2, 6, 1, 7, 3, 5, 0, 8];
  const mix = (a, b, p) => a + (b - a) * p;
  const bord = (t, ouvert) => {                                // le bord de la paupière (courbe de Bézier)
    const cy = mix(222, 28, ouvert), u = 1 - t;
    return { x: 48 * u * u + 360 * u * t + 312 * t * t, y: 140 * u * u + 2 * cy * u * t + 140 * t * t };
  };
  const cil = (t, long, ouvert, ecart = 0) => {                // un cil qui s'affine, courbé vers l'extérieur
    const b = bord(t, ouvert), dx = (t - 0.5) * 1.35 + ecart, n = Math.hypot(dx, 1);
    const sens = mix(1, -1, ouvert), vx = dx / n * long, vy = sens / n * long;
    const mx = b.x + vx * 0.35, my = b.y + vy * 0.62;
    return `M${b.x - 1.5} ${b.y}Q${mx - 1} ${my} ${b.x + vx} ${b.y + vy}Q${mx + 1.6} ${my} ${b.x + 1.5} ${b.y}Z`;
  };
  const bouquet = (k, ouvert) => [-0.24, -0.08, 0.08, 0.24].map(e => cil(PLACES[k], MM[k] * 5.6, ouvert, e)).join("");
  const naturels = ouvert => Array.from({ length: 25 }, (_, k) => { const t = 0.05 + k * 0.0375; return cil(t, 17 + 8 * Math.sin(Math.PI * t), ouvert); }).join("");

  const ligneMm = PLACES.map((t, k) => {
    const b = bord(t, 0), dx = (t - 0.5) * 1.35, n = Math.hypot(dx, 1), l = MM[k] * 5.6 + 15;
    return `<text x="${b.x + dx / n * l}" y="${b.y + l / n + 4}" data-mm="${k}">${MM[k]}</text>`;
  }).join("");

  $("#oeil").innerHTML = `
    <defs>
      <radialGradient id="peau" cx=".5" cy=".45" r=".75"><stop offset="0" stop-color="#dcae8b"/><stop offset="1" stop-color="#c08a66"/></radialGradient>
      <radialGradient id="iris"><stop offset=".3" stop-color="#8a5a34"/><stop offset=".85" stop-color="#5a3522"/><stop offset="1" stop-color="#3a2015"/></radialGradient>
      <clipPath id="fente"><path id="fente-p"/></clipPath>
    </defs>
    <rect width="360" height="330" fill="url(#peau)"/>
    <path d="M46 78C96 40 190 26 320 66 200 44 110 58 46 78z" fill="#4a2e1f" opacity=".85"/>
    <g clip-path="url(#fente)"><rect width="360" height="330" fill="#fdf8f2"/><g id="globe"><circle cx="180" cy="136" r="43" fill="url(#iris)"/><circle cx="180" cy="136" r="18" fill="#1d100a"/><circle cx="194" cy="121" r="7" fill="#fff"/></g></g>
    <path id="paupiere" fill="#c99470"/>
    <path id="pli" fill="none" stroke="#8f5c3e" stroke-width="2" stroke-linecap="round" opacity=".6"/>
    <g id="patch"><path d="M44 158C90 214 270 214 316 158 330 222 270 306 180 306S30 222 44 158z" fill="#fbf1ec"/><path d="M58 186C110 296 250 296 302 186" fill="none" stroke="#ecd3c9" stroke-width="1.5" stroke-dasharray="2 5"/>
      <g font-family="Quicksand, sans-serif" font-size="12" font-weight="600" fill="#8a6350" text-anchor="middle">${ligneMm}</g></g>
    <path id="naturels" fill="#3a2015" opacity=".7"/>
    <path id="poses" fill="#160c07"/>
    <path id="trait" fill="none" stroke="#3a2015" stroke-width="3" stroke-linecap="round"/>
    <g id="cible"><circle r="13" fill="#e6c77a" opacity=".45"/><circle r="6.5" fill="#e6c77a" stroke="#7a4a2f" stroke-width="1.5"/></g>
    <g id="pince"><path id="tenu" fill="#160c07"/>
      <path d="M-3 12C-10 46 22 110 74 178l13-9C42 104 12 52 1 12z" fill="#c9a050"/><path d="M4 11C16 44 56 100 96 160l-9 9C44 108 8 54 1 13z" fill="#edd291"/></g>`;

  let place = 0, notes = [], t = 0.5, phase = 0, rates = 0, ouvert = 0, geste = false, boucle = 0, avant = 0, partie = 0;
  const dessinOeil = () => {
    const cy = mix(222, 28, ouvert);
    $("#fente-p").setAttribute("d", `M48 140Q180 ${cy} 312 140Q180 226 48 140Z`);
    $("#paupiere").setAttribute("d", `M48 140Q180 ${mix(60, 14, ouvert)} 312 140Q180 ${cy} 48 140Z`);
    $("#pli").setAttribute("d", `M56 128Q180 ${mix(62, 8, ouvert)} 304 128`);
    $("#trait").setAttribute("d", `M48 140Q180 ${cy} 312 140`);
    $("#naturels").setAttribute("d", naturels(ouvert));
    $("#poses").setAttribute("d", ORDRE.slice(0, place).map(k => bouquet(k, ouvert)).join(""));
  };
  const dessinPince = (recul = 20) => {
    const b = bord(t, 0);
    $("#pince").setAttribute("transform", `translate(${b.x} ${b.y + recul})`);
  };
  const viser = () => {
    const fini = place >= ORDRE.length;
    $("#cible").style.display = fini ? "none" : "";
    $("#pince").style.display = fini ? "none" : "";
    $$("#oeil [data-mm]").forEach(n => { const oui = !fini && +n.dataset.mm === ORDRE[place]; n.setAttribute("font-size", oui ? 19 : 12); n.setAttribute("fill", oui ? "#a52a20" : "#8a6350"); });
    if (fini) return;
    const b = bord(PLACES[ORDRE[place]], 0);
    $("#cible").setAttribute("transform", `translate(${b.x} ${b.y})`);
    $("#oeil").dataset.cible = PLACES[ORDRE[place]];
    const l = MM[ORDRE[place]] * 3;
    $("#tenu").setAttribute("d", [-9, -3, 3, 9].map(x => `M-1 0Q${x * .3} ${l * .5} ${x} ${l}Q${x * .5 + 1.5} ${l * .5} 1.4 0Z`).join(""));
  };
  const dessinPoints = () => {
    $("#points").innerHTML = ORDRE.map((_, k) => `<i class="${notes[k] || ""}"></i>`).join("");
    $("#points").setAttribute("aria-label", `${place} bouquet${place > 1 ? "s" : ""} posé${place > 1 ? "s" : ""} sur ${ORDRE.length}`);
  };
  const dire = m => { const a = $("#avis"); a.textContent = m; a.classList.remove("pop"); void a.offsetWidth; a.classList.add("pop"); };

  const image = h => {
    boucle = requestAnimationFrame(image);
    const dt = Math.min(50, h - avant || 16); avant = h;
    if (geste) return;
    phase += dt / 1000 * Math.PI * 2 / (CALME ? 7 : 4.4 - place * 0.16);   // un aller-retour de plus en plus rapide
    t = 0.5 + 0.45 * Math.sin(phase);
    $("#oeil").dataset.t = t;
    dessinPince();
  };
  const animer = (duree, dessin) => new Promise(fin => {
    const d = performance.now();
    const pas = h => { const p = Math.min(1, Math.max(0, (h - d) / duree)); dessin(p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) ** 2); p < 1 ? requestAnimationFrame(pas) : fin(); };
    requestAnimationFrame(pas);
  });

  async function poser() {
    if (geste || !boucle || place >= ORDRE.length) return;
    geste = true;
    const moi = partie, ecart = Math.abs(t - PLACES[ORDRE[place]]), aide = Math.min(rates, 4) * 0.02;   // plus on rate, plus c'est facile
    await animer(110, p => dessinPince(20 * (1 - p)));
    if (moi !== partie) return;
    if (ecart < 0.085 + aide) {
      const parfait = ecart < 0.04;
      notes.push(parfait ? "parfait" : "bien"); place++; rates = 0;
      vibrer(parfait ? [12, 30, 12] : 12); dire(parfait ? "parfait" : "joli"); dessinOeil(); dessinPoints(); viser();
      if (place === ORDRE.length) return finir(moi);
    } else {
      rates++; vibrer(60); dire("oups, presque");
      await animer(260, p => { ouvert = 0.09 * Math.sin(p * Math.PI * 2) ** 2; dessinOeil(); });   // la cliente papillonne
      if (moi !== partie) return;
      ouvert = 0; dessinOeil();
    }
    geste = false;
  }

  async function finir(moi) {
    cancelAnimationFrame(boucle); boucle = 0;
    $("#passer").hidden = true;
    const encore = () => moi === partie;
    await attendre(500); if (!encore()) return;
    dire("ouvre les yeux");
    await animer(450, p => { $("#patch").setAttribute("transform", `translate(0 ${p * 190})`); $("#patch").setAttribute("opacity", 1 - p); }); if (!encore()) return;
    const regarder = (de, a, ms) => animer(CALME ? 1 : ms, p => { ouvert = mix(de, a, p); dessinOeil(); });
    await regarder(0, 1, 900); if (!encore()) return;
    await attendre(450);
    await regarder(1, 0.05, 150); await regarder(0.05, 1, 230);
    await attendre(650); if (!encore()) return;
    const n = notes.filter(x => x === "parfait").length;
    $("#score").textContent = n >= 7 ? "des mains de fée" : n >= 4 ? "quelle belle pose" : "et voilà";
    const r = $("#oeil").getBoundingClientRect();
    ouverture = { x: r.left + r.width / 2, y: r.top + r.height * 136 / 330 };
    vibrer([30, 50, 90]);
    location.hash = "appli";
    petales(innerWidth / 2, innerHeight * 0.45, 34);
  }

  return {
    demarrer() {
      partie++; place = 0; notes = []; phase = 0; rates = 0; ouvert = 0; geste = false; avant = 0;
      $("#patch").setAttribute("transform", ""); $("#patch").setAttribute("opacity", 1);
      $("#avis").textContent = ""; $("#passer").hidden = false;
      dessinOeil(); dessinPoints(); viser(); dessinPince();
      cancelAnimationFrame(boucle); boucle = requestAnimationFrame(image);
    },
    stop() { partie++; cancelAnimationFrame(boucle); boucle = 0; },
    poser
  };
})();
// pointerdown : la pose part à l'instant où le doigt touche. Le clavier passe par click (detail = 0).
$("#table").addEventListener("pointerdown", e => { if (e.isPrimary && e.button === 0) jeu.poser(); });
$("#table").addEventListener("click", e => { if (e.detail === 0) jeu.poser(); });
$("#passer").addEventListener("click", () => { location.hash = "appli"; });

// ---------- 4. L'installer ----------
const choisirTel = tel => {
  $$("[data-tel]").forEach(b => b.setAttribute("aria-pressed", b.dataset.tel === tel));
  $$("[data-pour]").forEach(l => { l.hidden = l.dataset.pour !== tel; });
};
$$("[data-tel]").forEach(b => b.addEventListener("click", () => choisirTel(b.dataset.tel)));
choisirTel(/android/i.test(navigator.userAgent) ? "android" : "iphone");

// ---------- 5. Ses comptes ----------
$$("[data-c]").forEach(c => {
  c.checked = !!memo.coches[c.dataset.c];
  c.addEventListener("change", () => { memo.coches[c.dataset.c] = c.checked; retenir(); });
});
$("#prevenir").addEventListener("click", async () => {
  const champ = $("#email"), email = champ.value.trim(), err = $("#err");
  const ok = email && champ.checkValidity();
  err.hidden = ok;
  if (!ok) { err.textContent = "Écris l'adresse e-mail que tu as utilisée pour tes comptes."; champ.focus(); return; }
  const fait = c => $(`[data-c="${c}"]`).checked;
  const lignes = [["compte", "compte Supabase"], ["orga", "organisation TAH Beauty Room"], ["invite", "invitation envoyée"], ["brevo", "compte Brevo"]]
    .map(([c, nom]) => `${fait(c) ? "✅" : "⏳"} ${nom}`).join("\n");
  const text = `J'ai ouvert mon cadeau 🎁\n${lignes}\nMon e-mail : ${email}`;
  if (navigator.share) {
    try { await navigator.share({ text }); return; }
    catch (e) { if (e.name === "AbortError") return; }
  }
  location.href = "https://wa.me/?text=" + encodeURIComponent(text);
});

// ---------- Départ ----------
$("#reprendre").hidden = !SUITE.includes(memo.scene);
if (SUITE.includes(memo.scene)) $("#reprendre").href = "#" + memo.scene;
selonAdresse();
