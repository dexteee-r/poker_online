import type { Player } from "../types/game";

/** Mise à égaliser. Celle d'un joueur parti compte toujours : ses jetons sont dans le pot. */
export function getHighestBet(players: Player[]): number {
  return Math.max(0, ...players.map((p) => p.currentBet));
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
export function getRaiseLimits(player: Player, players: Player[], minimumRaise: number): RaiseLimits | null {
  const max = player.currentBet + player.chips; // la mise déjà posée fait partie du total
  const canBeAnswered = players.some((p) => p.id !== player.id && p.status === "active");
  if (max <= getHighestBet(players) || !canBeAnswered) return null;
  return { min: Math.min(minimumRaise, max), max };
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
