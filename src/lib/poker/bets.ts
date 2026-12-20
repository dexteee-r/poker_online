import type { GameState, Player } from "../types/game";

type BettingState = Pick<GameState, "players" | "phase" | "bigBlind">;

/**
 * Mise à égaliser. Celle d'un joueur parti compte toujours : ses jetons sont dans le pot.
 * Avant le flop, c'est au moins la grosse blind, même si celui qui la doit n'a pas pu la payer
 * en entier — sauf pour un joueur seul face à des tapis : personne ne pourrait suivre le surplus.
 */
export function getBetToMatch({ players, phase, bigBlind }: BettingState): number {
  const highestBet = Math.max(0, ...players.map((p) => p.currentBet));
  const canStillBet = players.filter((p) => p.status === "active").length;
  return phase === "preflop" && canStillBet > 1 ? Math.max(bigBlind, highestBet) : highestBet;
}

/** Bornes d'une relance, en mise totale du tour (« relancer à »). `max` = tapis. */
export interface RaiseLimits {
  min: number;
  max: number;
}

/**
 * Relances possibles pour un joueur, ou null s'il ne peut que suivre ou se coucher : pas assez
 * de jetons, ou plus aucun adversaire capable de répondre.
 */
export function getRaiseLimits(player: Player, state: BettingState & Pick<GameState, "minimumRaise">): RaiseLimits | null {
  const max = player.currentBet + player.chips; // la mise déjà posée fait partie du total
  const canBeAnswered = state.players.some((p) => p.id !== player.id && p.status === "active");
  if (max <= getBetToMatch(state) || !canBeAnswered) return null;
  return { min: Math.min(state.minimumRaise, max), max };
}

export function clampRaise(amount: number, { min, max }: RaiseLimits): number {
  return Math.min(max, Math.max(min, Math.round(amount)));
}

/** Relance d'une part du pot, calculée comme au poker : on suit d'abord, puis on ajoute la part. */
export function getPotRaise(
  potShare: number,
  pot: number,
  callAmount: number,
  highestBet: number,
  limits: RaiseLimits
): number {
  return clampRaise(highestBet + potShare * (pot + callAmount), limits);
}
