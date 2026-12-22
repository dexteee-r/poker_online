/**
 * GAME-3 : règles du rachat par le mini-jeu. Le serveur décide seul des jetons :
 * le client n'envoie qu'un score, que le serveur borne par la durée réellement jouée.
 */

/** Rachats permis par joueur et par partie. */
export const MAX_REBUYS = 1;

/** Score qui donne le plafond (environ une minute de course sans faute). */
export const SCORE_FOR_CAP = 1000;

/**
 * Score maximal possible par seconde de jeu. Le jeu va au plus à 22,5 points par seconde
 * (voir runner.ts, un test vérifie l'écart) : la marge couvre la latence du réseau.
 */
export const MAX_POINTS_PER_SECOND = 25;

/** Jetons gagnables au plus : la moitié de la mise de départ de la table. */
export const rebuyCap = (buyIn: number) => Math.floor(buyIn / 2);

export function chipsForScore(score: number, buyIn: number): number {
  const cap = rebuyCap(buyIn);
  return Math.min(cap, Math.floor((Math.max(0, score) * cap) / SCORE_FOR_CAP));
}

/** Score retenu : entier, positif, et jamais plus que ce que la durée de la course permet. */
export function acceptedScore(claimed: unknown, elapsedMs: number): number {
  if (typeof claimed !== "number" || !Number.isFinite(claimed) || claimed < 0) return 0;
  const possible = Math.floor((Math.max(0, elapsedMs) / 1000) * MAX_POINTS_PER_SECOND);
  return Math.min(Math.floor(claimed), possible);
}
