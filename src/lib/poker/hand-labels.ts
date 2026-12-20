import type { HandRank } from "../types/game";

/** Nom des mains affiché aux joueurs. */
export const HAND_LABELS: Record<HandRank, string> = {
  high_card: "Carte haute",
  one_pair: "Paire",
  two_pair: "Deux paires",
  three_of_a_kind: "Brelan",
  straight: "Suite",
  flush: "Couleur",
  full_house: "Full",
  four_of_a_kind: "Carré",
  straight_flush: "Quinte flush",
  royal_flush: "Quinte flush royale",
};
