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
      solde_recu: false, solde_recu_le: null, solde_mode: "", statut: "a_venir", note: "", source: "pro", cree_le: new Date().toISOString()
    }, extra);
  };
  let n = 0;
  const presta = [
    { id: 1, nom: "Pose cil à cil", description: "Un cil synthétique posé sur chaque cil naturel, effet naturel.", prix: 55, duree_min: 120, acompte: true, acompte_montant: 15, actif: true, ordre: 1 },
    { id: 2, nom: "Pose volume russe", description: "Des bouquets de cils très fins, effet plus fourni.", prix: 75, duree_min: 150, acompte: true, acompte_montant: 20, actif: true, ordre: 2 },
    { id: 3, nom: "Remplissage (moins de 3 sem.)", description: "", prix: 40, duree_min: 75, acompte: false, acompte_montant: 0, actif: true, ordre: 3 },
    { id: 4, nom: "Rehaussement de cils", description: "Courbe et teinte vos cils naturels, tenue 6 à 8 semaines.", prix: 45, duree_min: 60, acompte: true, acompte_montant: 10, actif: true, ordre: 4 },
    { id: 5, nom: "Dépose", description: "", prix: 15, duree_min: 30, acompte: false, acompte_montant: 0, actif: true, ordre: 5 }
  ];
  const clientes = [
    { id: "demo-c1", prenom: "Camille", nom: "Durand", tel: "0612345678", email: "camille@exemple.fr", notes: "Yeux sensibles : colle sans fumée.", cree_le: "2026-09-01T10:00:00Z" },
    { id: "demo-c2", prenom: "Inès", nom: "Bernard", tel: "0623456789", email: "ines@exemple.fr", notes: "", cree_le: "2026-10-03T10:00:00Z" },
    { id: "demo-c3", prenom: "Sarah", nom: "Petit", tel: "0634567890", email: "sarah@exemple.fr", notes: "", cree_le: "2026-11-12T10:00:00Z" }
  ];
  const hier = ajouterJours(auj, -1);
  const rdv = [
    a(-24, "10:00", 0, 1, "demo-c1", { statut: "fait", acompte_recu: true, acompte_recu_le: ajouterJours(auj, -27), acompte_mode: "Wero", solde_recu: true, solde_recu_le: ajouterJours(auj, -24), solde_mode: "Espèces", note: "Courbure C, 10-12 mm, colle Sky S+." }),
    a(-3, "14:00", 0, 3, "demo-c1", { statut: "fait", solde_recu: true, solde_recu_le: ajouterJours(auj, -3), solde_mode: "CB", note: "Remplissage RAS, garder C 11 mm." }),
    a(-1, "10:00", 0, 4, "demo-c2", { statut: "fait", acompte_recu: true, acompte_recu_le: ajouterJours(hier, -2), acompte_mode: "Lydia" }),
    a(0, "11:00", 0, 2, "demo-c3", { acompte_recu: true, acompte_recu_le: hier, acompte_mode: "Virement", source: "en_ligne" }),
    a(0, "15:00", 0, 5, "demo-c2"),
    a(2, "09:30", 0, 1, "demo-c2", { source: "en_ligne" }),
    a(5, "13:00", 0, 3, "demo-c3")
  ];
  return {
    reglages: {
      id: 1, nom_salon: "TAH Beauty Room",
      accueil: "Salon privé à Mérignac – Bordeaux. L'adresse exacte vous est envoyée après la réservation.",
      conseils: "Venez sans maquillage : pas de mascara, eyeliner ou corps gras sur les yeux.\nDéjà des extensions ? Au-delà de 3 semaines, une dépose sera nécessaire.\nPlus de 15 min de retard : le rendez-vous pourra être annulé.\nÉvitez café et energy drinks avant le rendez-vous.",
      paiement_acompte: "Par Wero ou Lydia au 06 00 00 00 00, ou par virement (IBAN : FR76 0000 0000 0000). Indiquez votre prénom en référence.",
      delai_acompte_heures: 48,
      regle_annulation: "L'acompte est conservé en cas d'annulation moins de 48 h avant le rendez-vous.",
      adresse: "12 rue des Exemples, 33700 Mérignac", infos_acces: "Interphone « TAH », 2e étage. Stationnement gratuit dans la rue.",
      pas_minutes: 30, battement_minutes: 15, delai_min_heures: 12, horizon_jours: 60
    },
    prestations: presta,
    horaires: [1, 2, 3, 4, 5].map(j => ({ id: j, jour: j, debut: "09:30:00", fin: "19:30:00" })).concat([{ id: 6, jour: 6, debut: "09:30:00", fin: "16:00:00" }]),
    fermetures: [],
    clientes, rdv
  };
};
