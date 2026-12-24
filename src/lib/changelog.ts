/**
 * Journal des versions, affiché sur la page /nouveautes.
 * À chaque mise en ligne qui change quelque chose pour les joueurs : ajouter une entrée EN HAUT
 * et mettre le même numéro dans package.json (un test vérifie qu'ils sont égaux).
 */
export interface Release {
  version: string;
  date: string; // AAAA-MM-JJ
  title: string;
  changes: string[];
}

export const CHANGELOG: Release[] = [
  {
    version: "0.9.1",
    date: "2026-12-24",
    title: "La vidéo du carré",
    changes: ["Gagner avec un carré lance enfin sa propre vidéo de la mascotte : les dix combinaisons ont maintenant la leur."],
  },
  {
    version: "0.9.0",
    date: "2026-12-23",
    title: "Un Lobby en direct, et tout en français",
    changes: [
      "La liste des tables se met à jour toute seule : nouvelles tables, joueurs qui arrivent, parties lancées ou finies. Plus besoin de « Rafraîchir ».",
      "À la table, une petite bulle annonce qui arrive et qui part.",
      "Les derniers textes en anglais (accueil, connexion, profil, admin) sont traduits.",
    ],
  },
  {
    version: "0.8.0",
    date: "2026-12-22",
    title: "Une vraie barre de navigation",
    changes: [
      "La même barre en haut de toutes les pages : Jouer, Profil, Recharge, Nouveautés (et Admin pour l'admin), avec la page où tu es soulignée.",
      "Ton solde et ton pseudo sont toujours visibles, et la déconnexion est à portée de clic.",
      "Sur téléphone, les liens passent dans un menu.",
      "La barre de la table affiche son nom, les blindes et le pot ; les boutons ont une bulle d'aide.",
      "Les onglets vides du profil ont disparu.",
    ],
  },
  {
    version: "0.7.0",
    date: "2026-12-22",
    title: "Une voix, de vrais jetons, et la suite fêtée",
    changes: [
      "De vrais jetons de casino sur la table : ils tombent en cascade sur la mise et le montant défile.",
      "En fin de tour, les mises volent jusqu'au pot ; à la fin de la main, le pot vole jusqu'au gagnant.",
      "La suite a enfin sa vidéo de victoire.",
      "À la fin de la main, une voix féminine dit en français le nom de la combinaison gagnante.",
      "Sur grand écran, les combinaisons ont leur propre colonne, à droite de l'historique, avec les explications et les cartes d'exemple.",
      "Le menu du son n'est plus caché par l'historique.",
    ],
  },
  {
    version: "0.6.0",
    date: "2026-12-22",
    title: "La mascotte fête les victoires",
    changes: [
      "Une vidéo de la mascotte pour chaque combinaison gagnante : carte haute, paire, deux paires, brelan, couleur, full, quinte flush et quinte flush royale.",
      "Les cartes du tableau et le nom du gagnant restent lisibles par-dessus.",
      "Si ton appareil demande moins d'animations, ou si la vidéo ne charge pas, la fête reste discrète.",
    ],
  },
  {
    version: "0.5.0",
    date: "2026-12-22",
    title: "Mini-jeu pour revenir dans la partie",
    changes: [
      "Ruiné en pleine partie ? Un mini-jeu de course te permet de gagner des jetons : saute les piles de jetons, baisse-toi sous les cartes.",
      "Ton meilleur score donne jusqu'à la moitié de la mise de départ, et tu rejoues à la main suivante. Un seul rachat par partie.",
      "Si la partie se termine pendant que tu joues, les gains sont perdus.",
      "Une page Nouveautés, avec la version du site : le badge en haut du Lobby.",
    ],
  },
  {
    version: "0.4.0",
    date: "2026-12-22",
    title: "Sons et animations",
    changes: [
      "Bouton Son sur la table : couper les sons, régler le volume, allumer la musique de fond (coupée au départ).",
      "Un son et un bandeau quand c'est ton tour, puis un tic-tac pendant les 10 dernières secondes.",
      "Un bandeau « Tapis ! » et son son quand quelqu'un mise tout.",
      "Une fête à chaque victoire, plus grande selon la combinaison : étincelles, confettis, secousse pour un carré ou mieux.",
      "Les jetons arrivent sur la table, le pot bat quand il grossit, les cartes sont distribuées une à une.",
    ],
  },
  {
    version: "0.3.0",
    date: "2026-12-22",
    title: "Retours de la première soirée",
    changes: [
      "Créer une table avec ses réglages : blinds, nombre de places (2 à 6), mise de départ, temps par tour.",
      "Les mises apparaissent en piles de jetons devant chaque joueur et au milieu de la table.",
      "Les combinaisons sont affichées sur le côté, avec ta main du moment mise en avant.",
      "Changer de pseudo depuis le profil.",
    ],
  },
  {
    version: "0.2.0",
    date: "2026-12-20",
    title: "De vraies parties",
    changes: [
      "Salle d'attente : le créateur lance la partie, la mise est prélevée sur le solde, le dernier en lice gagne.",
      "Tapis, pots secondaires et pots partagés réglés correctement.",
      "Partir et revenir garde sa place, ses cartes et ses jetons.",
      "Cartes montrées à l'abattage, jusqu'à 6 joueurs, compte à rebours visible, historique de la main.",
      "Section Recharge pour se refaire une mise après une partie.",
      "Côté admin : codes d'invitation listés, ajout ou retrait de jetons.",
      "Sécurité renforcée : sessions, connexions, réglages de production.",
    ],
  },
  {
    version: "0.1.0",
    date: "2026-08-26",
    title: "Première version jouable",
    changes: [
      "Comptes sur invitation et connexion.",
      "Moteur de Texas Hold'em complet : distribution, tours d'enchères, abattage.",
      "Jeu en temps réel à plusieurs, cartes des autres toujours cachées.",
      "30 secondes par tour, sinon le jeu passe ou se couche pour toi.",
      "Lobby pour créer et rejoindre des tables.",
    ],
  },
];

export const CURRENT_VERSION = CHANGELOG[0].version;
