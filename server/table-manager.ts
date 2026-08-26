import type { HandResult, Player, ServerGameState, TableSummary } from "../src/lib/types/game";
import { getNextDealerIndex } from "../src/lib/poker/table";
import {
  advancePhase,
  applyAction,
  getNextToAct,
  isBettingRoundComplete,
  isHandOver,
  resolveShowdown,
  startHand,
  validateAction,
} from "../src/lib/poker/game-state";
import type { PlayerAction, ActionResult } from "../src/lib/types/game";

const STARTING_STACK = 1000;
const SMALL_BLIND = 10;
const BIG_BLIND = 20;

// État en mémoire, un seul process. Pas de persistance : redémarrer le serveur vide les tables.
// Simplification volontaire tant que le Lobby (Sprint 4) n'existe pas.
const tables = new Map<string, ServerGameState>();

function createTable(tableId: string): ServerGameState {
  return {
    id: tableId,
    phase: "waiting",
    players: [],
    communityCards: [],
    pot: 0,
    currentPlayerIndex: 0,
    dealerIndex: 0,
    smallBlind: SMALL_BLIND,
    bigBlind: BIG_BLIND,
    minimumRaise: BIG_BLIND,
    deck: [],
    lastRaiseAmount: BIG_BLIND,
    lastAggressorIndex: -1,
    actedThisRound: [],
  };
}

export function getOrCreateTable(tableId: string): ServerGameState {
  let table = tables.get(tableId);
  if (!table) {
    table = createTable(tableId);
    tables.set(tableId, table);
  }
  return table;
}

function setTable(tableId: string, state: ServerGameState): void {
  tables.set(tableId, state);
}

/**
 * LOBBY-1 : instantané des tables ouvertes, pour la liste affichée dans le Lobby.
 */
export function listTables(): TableSummary[] {
  return Array.from(tables.entries()).map(([id, state]) => ({
    id,
    playerCount: state.players.filter((p) => p.status !== "eliminated").length,
    phase: state.phase,
  }));
}

function eligibleCount(state: ServerGameState): number {
  return state.players.filter((p) => p.status !== "eliminated").length;
}

/**
 * Assoit un joueur à la table (ou le retrouve s'il est déjà assis). Démarre
 * automatiquement la première main quand on passe à 2+ joueurs éligibles.
 */
export function addPlayerToTable(tableId: string, playerId: string, name: string): ServerGameState {
  let state = getOrCreateTable(tableId);

  const alreadySeated = state.players.some((p) => p.id === playerId);
  if (!alreadySeated) {
    const newPlayer: Player = {
      id: playerId,
      name,
      chips: STARTING_STACK,
      status: "waiting",
      hand: [],
      currentBet: 0,
      seatIndex: state.players.length,
    };
    state = { ...state, players: [...state.players, newPlayer] };
  }

  if (state.phase === "waiting" && eligibleCount(state) >= 2) {
    state = startHand(state);
  }

  setTable(tableId, state);
  return state;
}

/**
 * Démarre la main suivante avec rotation du dealer. No-op s'il reste <2 joueurs éligibles.
 */
export function startNextHand(tableId: string): ServerGameState | null {
  const state = tables.get(tableId);
  if (!state) return null;
  if (eligibleCount(state) < 2) return state;

  // startHand remet lui-même les joueurs éligibles à "active", mais getNextDealerIndex
  // a besoin que ce soit déjà le cas pour trouver un dealer valide (les statuts de la
  // main précédente, ex: "folded", sont encore en place à ce stade).
  const resetPlayers = state.players.map((p) =>
    p.status !== "eliminated" ? { ...p, status: "active" as const } : p
  );
  const dealerIndex = getNextDealerIndex(state.dealerIndex, resetPlayers);
  const next = startHand({ ...state, players: resetPlayers, dealerIndex });
  setTable(tableId, next);
  return next;
}

export function validatePlayerAction(tableId: string, playerId: string, action: PlayerAction): ActionResult {
  const state = getOrCreateTable(tableId);
  return validateAction(state, playerId, action);
}

export function applyPlayerAction(
  tableId: string,
  playerId: string,
  action: PlayerAction
): { state: ServerGameState; handResult?: HandResult } {
  const state = getOrCreateTable(tableId);
  const { state: nextState, handResult } = applyAction(state, playerId, action);
  setTable(tableId, nextState);
  return { state: nextState, handResult };
}

/**
 * Retire un joueur (déconnexion ou départ explicite). S'il était encore en lice dans
 * la main en cours, on le force au statut "eliminated" et on referme le tour de mise
 * si besoin — sans passer par validateAction (une déconnexion n'attend pas son tour).
 */
export function removePlayer(
  tableId: string,
  playerId: string
): { state: ServerGameState; handResult?: HandResult } | null {
  const state = tables.get(tableId);
  if (!state) return null;

  const playerIndex = state.players.findIndex((p) => p.id === playerId);
  if (playerIndex === -1) return { state };

  const wasInHand =
    state.players[playerIndex].status === "active" || state.players[playerIndex].status === "all-in";
  const players = state.players.map((p, i) =>
    i === playerIndex ? { ...p, status: "eliminated" as const } : p
  );
  let next: ServerGameState = { ...state, players };

  if (!wasInHand || state.phase === "waiting" || state.phase === "showdown") {
    setTable(tableId, next);
    return { state: next };
  }

  if (isHandOver(next)) {
    const { state: resolved, result } = resolveShowdown(next);
    setTable(tableId, resolved);
    return { state: resolved, handResult: result };
  }

  if (isBettingRoundComplete(next)) {
    next = advancePhase(next);
    if (next.phase === "showdown") {
      const { state: resolved, result } = resolveShowdown(next);
      setTable(tableId, resolved);
      return { state: resolved, handResult: result };
    }
  } else if (next.currentPlayerIndex === playerIndex) {
    next = { ...next, currentPlayerIndex: getNextToAct(next.players, playerIndex) };
  }

  setTable(tableId, next);
  return { state: next };
}
