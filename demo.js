// Données du MODE DÉMO (quand Supabase n'est pas branché). Tout est inventé.
// Les dates sont calculées à partir d'aujourd'hui, pour que l'agenda ait toujours de quoi montrer.
window.donneesDemo = function () {
  const auj = aujourdhui();
  const a = (jours, h, min, idPresta, idCliente, extra = {}) => {
    const p = presta.find(x => x.id === idPresta), debut = dateParis(ajouterJours(auj, jours), h);
    return Object.assign({
      id: "demo-rdv-" + (++n), cliente_id: idCliente, prestation_id: p.id, prestation_nom: p.nom,
      debut: debut.toISOString(), fin: new Date(+debut + (min || p.duree_min) * 60000).toISOString(),
      prix: p.prix, acompte: p.acompte ? p.acompte_montant : 0, acompte_recu: false, acompte_recu_le: null, acompte_mode: "",
      solde_recu: false, solde_recu_le: null, solde_mode: "", statut: "a_venir", note: "", mapping: null, diametre: "", source: "pro", cree_le: new Date().toISOString()
    }, extra);
  };
  let n = 0;
  const presta = [
    { id: 1, nom: "Pose cil à cil", description: "Un cil synthétique posé sur chaque cil naturel, effet naturel.", prix: 55, duree_min: 120, acompte: true, acompte_montant: 15, actif: true, ordre: 1, photo: "" },
    { id: 2, nom: "Pose volume russe", description: "Des bouquets de cils très fins, effet plus fourni.", prix: 75, duree_min: 150, acompte: true, acompte_montant: 20, actif: true, ordre: 2 },
    { id: 3, nom: "Remplissage (moins de 3 sem.)", description: "", prix: 40, duree_min: 75, acompte: false, acompte_montant: 0, actif: true, ordre: 3 },
    { id: 4, nom: "Rehaussement de cils", description: "Courbe et teinte vos cils naturels, tenue 6 à 8 semaines.", prix: 45, duree_min: 60, acompte: true, acompte_montant: 10, actif: true, ordre: 4 },
    { id: 5, nom: "Dépose", description: "", prix: 15, duree_min: 30, acompte: false, acompte_montant: 0, actif: true, ordre: 5 }
  ];
  const vide = { notes: "", anniversaire: null, instagram: "", boisson: "", aime: "", allergies: "", allergies_accord: false, photo: "", parrain_id: null };
  const clientes = [
    { ...vide, id: "demo-c1", prenom: "Camille", nom: "Durand", tel: "0612345678", email: "camille@exemple.fr", notes: "Yeux sensibles : colle sans fumée.",
      anniversaire: "1998-05-12", instagram: "camille.d", boisson: "Thé vert", aime: "Rendu naturel", allergies: "Aucune connue", allergies_accord: true, parrain_id: "demo-c3", cree_le: "2026-09-01T10:00:00Z" },
    { ...vide, id: "demo-c2", prenom: "Inès", nom: "Bernard", tel: "0623456789", email: "ines@exemple.fr", boisson: "Eau pétillante", cree_le: "2026-10-03T10:00:00Z" },
    { ...vide, id: "demo-c3", prenom: "Sarah", nom: "Petit", tel: "0634567890", email: "sarah@exemple.fr", instagram: "sarah.ptt", aime: "Effet œil de biche", cree_le: "2026-11-12T10:00:00Z" },
    { ...vide, id: "demo-c4", prenom: "Léa", nom: "Martin", tel: "0645678901", email: "lea@exemple.fr", cree_le: new Date().toISOString() }
  ];
  const zones = (...l) => l.map(([x, c]) => ({ l: x, c }));
  const hier = ajouterJours(auj, -1);
  const rdv = [
    a(-24, "10:00", 0, 1, "demo-c1", { statut: "fait", acompte_recu: true, acompte_recu_le: ajouterJours(auj, -27), acompte_mode: "Wero", solde_recu: true, solde_recu_le: ajouterJours(auj, -24), solde_mode: "Espèces", note: "Colle Sky S+. Zone 5 plus dense pour allonger le regard.", diametre: "0,07", mapping: zones([8, "C"], [9, "C"], [10, "CC"], [11, "CC"], [12, "D"]) }),
    a(-60, "10:00", 0, 1, "demo-c1", { statut: "fait", solde_recu: true, solde_recu_le: ajouterJours(auj, -60), solde_mode: "Espèces", note: "Première pose." }),
    a(-45, "10:00", 0, 3, "demo-c1", { statut: "fait", solde_recu: true, solde_recu_le: ajouterJours(auj, -45), solde_mode: "CB" }),
    a(-3, "14:00", 0, 3, "demo-c1", { statut: "fait", solde_recu: true, solde_recu_le: ajouterJours(auj, -3), solde_mode: "CB", note: "Remplissage RAS.", diametre: "0,07", mapping: zones([8, "C"], [9, "C"], [10, "CC"], [11, "CC"], [12, "D"]) }),
    a(-1, "10:00", 0, 4, "demo-c2", { statut: "fait", acompte_recu: true, acompte_recu_le: ajouterJours(hier, -2), acompte_mode: "Lydia" }),
    a(0, "11:00", 0, 2, "demo-c3", { acompte_recu: true, acompte_recu_le: hier, acompte_mode: "Virement", source: "en_ligne" }),
    a(0, "15:00", 0, 5, "demo-c2"),
    a(2, "09:30", 0, 1, "demo-c2", { source: "en_ligne" }),
    a(5, "13:00", 0, 3, "demo-c3"),
    a(3, "16:00", 0, 4, "demo-c4", { statut: "demande", source: "en_ligne" })
  ];
  return {
    reglages: {
      id: 1, nom_salon: "TAH Beauty Room", prenom_pro: "Tahïs", email_pro: "",
      accueil: "Salon privé à Mérignac – Bordeaux. L'adresse exacte vous est envoyée après la réservation.",
      conseils: "Venez sans maquillage : pas de mascara, eyeliner ou corps gras sur les yeux.\nDéjà des extensions ? Au-delà de 3 semaines, une dépose sera nécessaire.\nPlus de 15 min de retard : le rendez-vous pourra être annulé.\nÉvitez café et energy drinks avant le rendez-vous.",
      paiement_acompte: "Par Wero ou Lydia au 06 00 00 00 00, ou par virement (IBAN : FR76 0000 0000 0000). Indiquez votre prénom en référence.",
      delai_acompte_heures: 48,
      regle_annulation: "L'acompte est conservé en cas d'annulation moins de 48 h avant le rendez-vous.",
      adresse: "12 rue des Exemples, 33700 Mérignac", infos_acces: "Interphone « TAH », 2e étage. Stationnement gratuit dans la rue.",
      mentions: "TAH Beauty Room · [Prénom Nom], micro-entreprise · SIRET [à compléter] · contact : [e-mail du salon]",
      pas_minutes: 30, battement_minutes: 15, delai_min_heures: 12, horizon_jours: 60
    },
    prestations: presta,
    horaires: [1, 2, 3, 4, 5].map(j => ({ id: j, jour: j, debut: "09:30:00", fin: "19:30:00" })).concat([{ id: 6, jour: 6, debut: "09:30:00", fin: "16:00:00" }]),
    fermetures: [],
    ouvertures: [],
    avis: [
      { id: 1, prenom: "Camille D.", note: 5, texte: "Pose magnifique et très naturelle, je recommande les yeux fermés !", le: ajouterJours(auj, -20), visible: true },
      { id: 2, prenom: "Inès B.", note: 5, texte: "Moment super doux, on se sent comme à la maison.", le: ajouterJours(auj, -9), visible: true },
      { id: 3, prenom: "Sarah P.", note: 4, texte: "Très pro, tenue parfaite trois semaines.", le: ajouterJours(auj, -2), visible: true }
    ],
    fidelite: [{ id: 1, poses_min: 0, nom: "Niveau 1", avantage: "" }, { id: 2, poses_min: 3, nom: "Niveau 2", avantage: "-5 € sur le remplissage" }, { id: 3, poses_min: 8, nom: "Niveau 3", avantage: "Un rehaussement offert" }],
    clientes, rdv
  };
};
