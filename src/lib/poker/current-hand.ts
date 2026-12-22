import type { Card, HandRank } from "../types/game";
import { findBestHand } from "./hand-evaluator";

/** Combinaison que le joueur tient en ce moment, ou null s'il n'a pas de cartes. */
export function currentHandRank(holeCards: Card[], communityCards: Card[]): HandRank | null {
  if (holeCards.length < 2) return null;
  // Avant le flop, il n'y a que deux cartes : une paire ou rien.
  if (holeCards.length + communityCards.length < 5) {
    return holeCards[0].rank === holeCards[1].rank ? "one_pair" : "high_card";
  }
  return findBestHand(holeCards, communityCards).rank;
}
