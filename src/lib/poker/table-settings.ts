import { BUY_IN, MAX_PLAYERS } from "./constants";

/** Réglages choisis par le créateur d'une table. Ils ne changent plus ensuite. */
export interface TableSettings {
  smallBlind: number;
  bigBlind: number;
  maxPlayers: number;
  buyIn: number;
  turnSeconds: number;
}

// Des listes fermées plutôt que des nombres libres : rien d'absurde ne peut arriver du réseau.
export const BLIND_OPTIONS = [
  { smallBlind: 5, bigBlind: 10 },
  { smallBlind: 10, bigBlind: 20 },
  { smallBlind: 25, bigBlind: 50 },
  { smallBlind: 50, bigBlind: 100 },
  { smallBlind: 100, bigBlind: 200 },
] as const;
export const SEAT_OPTIONS = [2, 3, 4, 5, 6] as const;
export const BUY_IN_OPTIONS = [500, 1000, 2000, 5000] as const;
export const TURN_SECONDS_OPTIONS = [15, 30, 45, 60] as const;

/** Un tapis de départ doit couvrir au moins 20 grosses blinds, sinon la partie se joue à pile ou face. */
export const MIN_BIG_BLINDS_IN_BUY_IN = 20;

export const DEFAULT_TABLE_SETTINGS: TableSettings = {
  smallBlind: 10,
  bigBlind: 20,
  maxPlayers: MAX_PLAYERS,
  buyIn: BUY_IN,
  turnSeconds: 30,
};

export function isCompatible(buyIn: number, bigBlind: number): boolean {
  return buyIn >= bigBlind * MIN_BIG_BLINDS_IN_BUY_IN;
}

const includes = (list: readonly number[], value: unknown): value is number =>
  typeof value === "number" && list.includes(value);

/** Réglages valides lus depuis le réseau, ou null. */
export function parseTableSettings(raw: unknown): TableSettings | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { smallBlind, bigBlind, maxPlayers, buyIn, turnSeconds } = raw as Record<string, unknown>;
  const blinds = BLIND_OPTIONS.find((b) => b.smallBlind === smallBlind && b.bigBlind === bigBlind);
  if (!blinds || !includes(SEAT_OPTIONS, maxPlayers) || !includes(BUY_IN_OPTIONS, buyIn)) return null;
  if (!includes(TURN_SECONDS_OPTIONS, turnSeconds) || !isCompatible(buyIn, blinds.bigBlind)) return null;
  return { ...blinds, maxPlayers, buyIn, turnSeconds };
}

// Passage des réglages du Lobby à la page de la table, dans l'adresse : /game/nom?blinds=10-20&places=6...
export function settingsToQuery(s: TableSettings): string {
  return new URLSearchParams({
    blinds: `${s.smallBlind}-${s.bigBlind}`,
    places: String(s.maxPlayers),
    mise: String(s.buyIn),
    temps: String(s.turnSeconds),
  }).toString();
}

/** Réglages lus dans l'adresse, ou null s'il n'y en a pas (on rejoint une table existante). */
export function settingsFromQuery(query: string): TableSettings | null {
  const params = new URLSearchParams(query);
  const [smallBlind, bigBlind] = (params.get("blinds") ?? "").split("-").map(Number);
  return parseTableSettings({
    smallBlind,
    bigBlind,
    maxPlayers: Number(params.get("places")),
    buyIn: Number(params.get("mise")),
    turnSeconds: Number(params.get("temps")),
  });
}
