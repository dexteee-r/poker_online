import type { HandEvent, HandRank, HandResult } from "../types/game";
import type { SoundName } from "./fx-config";

/** Niveau de fête d'une victoire, selon la combinaison gagnante. */
export type WinTier = "petite" | "moyenne" | "grande" | "legendaire";

const TIERS: Record<HandRank, WinTier> = {
  high_card: "petite",
  one_pair: "petite",
  two_pair: "moyenne",
  three_of_a_kind: "moyenne",
  straight: "moyenne",
  flush: "grande",
  full_house: "grande",
  four_of_a_kind: "legendaire",
  straight_flush: "legendaire",
  royal_flush: "legendaire",
};

/** Sans combinaison (tout le monde s'est couché), la victoire est modeste. */
export function winTier(rank: HandRank | null): WinTier {
  return rank ? TIERS[rank] : "petite";
}

/** La meilleure combinaison parmi les gagnants, ou null si personne n'a montré ses cartes. */
export function winningRank(result: HandResult): HandRank | null {
  const ranks = result.winners.flatMap((w) => (w.hand ? [w.hand] : []));
  if (ranks.length === 0) return null;
  return ranks.reduce((best, h) => (h.rankValue > best.rankValue ? h : best)).rank;
}

/**
 * Lignes d'historique apparues depuis l'état précédent. Une main neuve recommence l'historique :
 * il raccourcit, ou sa première ligne change.
 */
export function newHandEvents(previous: HandEvent[], next: HandEvent[]): HandEvent[] {
  const sameHand =
    next.length >= previous.length && (previous.length === 0 || JSON.stringify(previous[0]) === JSON.stringify(next[0]));
  return sameHand ? next.slice(previous.length) : next;
}

/** Joueurs qui viennent de faire tapis. */
export function allInPlayers(events: HandEvent[]): string[] {
  return events.flatMap((e) => ((e.type === "call" || e.type === "raise") && e.allIn ? [e.playerId] : []));
}

/** Sons à jouer pour ces lignes d'historique, sans doublon : un tapis couvre le bruit des jetons. */
export function soundsForEvents(events: HandEvent[]): Exclude<SoundName, "musique">[] {
  const sounds = new Set<Exclude<SoundName, "musique">>();
  for (const e of events) {
    if (e.type === "street") sounds.add("carte");
    if (e.type === "blind" || e.type === "call" || e.type === "raise") sounds.add("jeton");
  }
  if (allInPlayers(events).length > 0) {
    sounds.delete("jeton");
    sounds.add("tapis");
  }
  return [...sounds];
}

/** Le tic-tac sonne chaque seconde pendant les 10 dernières. */
export const TICK_FROM_SECONDS = 10;
