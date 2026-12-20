import type { Player } from "../types/game";

/** Mise à égaliser. Celle d'un joueur parti compte toujours : ses jetons sont dans le pot. */
export function getHighestBet(players: Player[]): number {
  return Math.max(0, ...players.map((p) => p.currentBet));
}
