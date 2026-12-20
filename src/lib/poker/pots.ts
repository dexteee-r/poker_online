/** Un étage du pot : le montant, et les sièges qui peuvent le gagner. */
export interface Pot {
  amount: number;
  eligibleSeats: number[];
}

export interface PotBreakdown {
  pots: Pot[];
  /** Mise que personne n'a suivie : rendue à son joueur, ce n'est pas un gain. */
  refund: { seat: number; amount: number } | null;
}

/**
 * ENGINE-6 : découpe les mises de la main en pot principal + side pots.
 *
 * Un joueur ne peut gagner, chez chaque adversaire, que l'équivalent de ce qu'il a
 * lui-même misé. Ex : mises 100 / 1000 / 1000 -> pot principal 300 (les trois joueurs)
 * + side pot 1800 (les deux gros tapis seulement).
 *
 * @param contributions mise totale de chaque siège sur toute la main
 * @param contenders sièges encore en lice (ni couchés, ni partis)
 */
export function buildPots(contributions: number[], contenders: number[]): PotBreakdown {
  const bets = [...contributions];

  const highest = Math.max(...bets);
  const topSeats = bets.flatMap((bet, seat) => (bet === highest ? [seat] : []));
  let refund: PotBreakdown["refund"] = null;
  if (topSeats.length === 1 && contenders.includes(topSeats[0])) {
    const seat = topSeats[0];
    const secondHighest = Math.max(0, ...bets.filter((_, i) => i !== seat));
    if (highest > secondHighest) {
      refund = { seat, amount: highest - secondHighest };
      bets[seat] = secondHighest;
    }
  }

  const levels = [...new Set(contenders.map((seat) => bets[seat]))].filter((l) => l > 0).sort((a, b) => a - b);

  // Aucun joueur en lice n'a misé (ex: pot laissé par des joueurs partis) : ils se le partagent.
  const total = bets.reduce((sum, bet) => sum + bet, 0);
  if (levels.length === 0 && total > 0) {
    return { pots: [{ amount: total, eligibleSeats: contenders }], refund };
  }

  let previous = 0;
  const pots = levels.map((level, i) => {
    // Le dernier étage ramasse aussi ce qu'un joueur couché aurait misé au-delà.
    const cap = i === levels.length - 1 ? Infinity : level;
    const floor = previous;
    previous = level;
    return {
      amount: bets.reduce((sum, bet) => sum + Math.max(0, Math.min(bet, cap) - floor), 0),
      eligibleSeats: contenders.filter((seat) => bets[seat] >= level),
    };
  });

  return { pots, refund };
}
