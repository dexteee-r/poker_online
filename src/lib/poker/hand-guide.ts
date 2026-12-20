import type { Card, HandRank, Rank, Suit } from "../types/game";

export interface HandGuideEntry {
  rank: HandRank;
  power: number; // 1 (la plus faible) à 10, comme `rankValue` dans l'évaluateur
  description: string;
  example: Card[];
  keyCards: number; // les premières cartes de l'exemple, celles qui font la combinaison
}

const SUITS: Record<string, Suit> = { h: "hearts", d: "diamonds", c: "clubs", s: "spades" };
/** "Ah 10s" → as de cœur, dix de pique. */
const cards = (text: string): Card[] =>
  text.split(" ").map((c) => ({ rank: c.slice(0, -1) as Rank, suit: SUITS[c.slice(-1)] }));

/** Les combinaisons, de la plus forte à la plus faible. */
export const HAND_GUIDE: HandGuideEntry[] = [
  { rank: "royal_flush", power: 10, keyCards: 5, example: cards("As Ks Qs Js 10s"), description: "10, valet, dame, roi et as de la même couleur. Imbattable." },
  { rank: "straight_flush", power: 9, keyCards: 5, example: cards("9h 8h 7h 6h 5h"), description: "Cinq cartes qui se suivent, toutes de la même couleur." },
  { rank: "four_of_a_kind", power: 8, keyCards: 4, example: cards("Qs Qh Qd Qc 4h"), description: "Quatre cartes de même valeur." },
  { rank: "full_house", power: 7, keyCards: 5, example: cards("Js Jh Jc 8d 8s"), description: "Un brelan et une paire." },
  { rank: "flush", power: 6, keyCards: 5, example: cards("Ad Jd 8d 6d 2d"), description: "Cinq cartes de la même couleur, sans qu'elles se suivent." },
  { rank: "straight", power: 5, keyCards: 5, example: cards("10c 9h 8s 7d 6c"), description: "Cinq cartes qui se suivent, de couleurs différentes. L'as peut aussi servir de 1." },
  { rank: "three_of_a_kind", power: 4, keyCards: 3, example: cards("7s 7h 7c Kd 2s"), description: "Trois cartes de même valeur." },
  { rank: "two_pair", power: 3, keyCards: 4, example: cards("Kh Ks 5d 5c 9s"), description: "Deux fois deux cartes de même valeur." },
  { rank: "one_pair", power: 2, keyCards: 2, example: cards("10h 10d As 6c 3h"), description: "Deux cartes de même valeur." },
  { rank: "high_card", power: 1, keyCards: 1, example: cards("Ac Jh 8s 5d 2h"), description: "Aucune combinaison : c'est la plus haute carte qui compte." },
];
