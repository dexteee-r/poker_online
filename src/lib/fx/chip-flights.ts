/** Ce qu'il faut savoir de la table pour savoir quels jetons doivent voler. */
export interface TableSnapshot {
  handKey: string; // change à chaque nouvelle main
  bets: Record<string, number>; // mise de chaque joueur pendant ce tour
  /** Gagnants affichés, ou null tant que la main n'est pas finie. */
  winners: { playerId: string; amountWon: number }[] | null;
}

export type ChipAnchor = "pot" | `bet:${string}` | `seat:${string}`;

export interface ChipFlight {
  from: ChipAnchor;
  to: ChipAnchor;
  amount: number;
  delayMs: number;
}

/** Les gains partent du pot une fois que les dernières mises y sont arrivées. */
export const WIN_FLIGHT_DELAY_MS = 450;

/**
 * Jetons à faire voler entre deux états de la table :
 * - une mise qui disparaît en fin de tour part vers le pot ;
 * - à la fin de la main, le pot part vers chaque gagnant.
 * Rien au premier état reçu, ni quand une nouvelle main commence (c'est le passé).
 */
export function chipFlights(prev: TableSnapshot | null, next: TableSnapshot): ChipFlight[] {
  if (!prev || prev.handKey !== next.handKey) return [];
  const flights: ChipFlight[] = [];
  for (const [playerId, bet] of Object.entries(prev.bets)) {
    if (bet > 0 && !((next.bets[playerId] ?? 0) > 0)) {
      flights.push({ from: `bet:${playerId}`, to: "pot", amount: bet, delayMs: 0 });
    }
  }
  if (next.winners && !prev.winners) {
    const delayMs = flights.length > 0 ? WIN_FLIGHT_DELAY_MS : 0;
    for (const { playerId, amountWon } of next.winners) {
      if (amountWon > 0) flights.push({ from: "pot", to: `seat:${playerId}`, amount: amountWon, delayMs });
    }
  }
  return flights;
}
