import type { Player, ServerGameState, TableSummary } from "../src/lib/types/game";
import { getNextDealerIndex } from "../src/lib/poker/table";
import {
  applyAction,
  canPlayNextHand,
  getNextToAct,
  progressHand,
  startHand,
  validateAction,
  type ApplyActionResult,
} from "../src/lib/poker/game-state";
import type { PlayerAction, ActionResult } from "../src/lib/types/game";

const STARTING_STACK = 1000;
const SMALL_BLIND = 10;
const BIG_BLIND = 20;

// État en mémoire, un seul process. Pas de persistance : redémarrer le serveur vide les tables.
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
    committed: [],
  };
}

export function getTable(tableId: string): ServerGameState | undefined {
  return tables.get(tableId);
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
 * Ferme la table si plus personne ne peut y jouer. Un joueur déconnecté mais encore dans
 * son délai de retour n'est pas "eliminated" : la table reste donc ouverte pour lui.
 */
export function closeTableIfAbandoned(tableId: string): boolean {
  const state = tables.get(tableId);
  if (!state || state.players.some((p) => p.status !== "eliminated")) return false;
  return tables.delete(tableId);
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

/**
 * Lance une main si au moins 2 joueurs ont des jetons, sinon remet la table en attente
 * (elle repartira au prochain joueur qui s'assoit).
 */
function dealOrWait(state: ServerGameState, rotateDealer: boolean): ApplyActionResult {
  // Les statuts de la main précédente (ex: "folded") sont encore en place : on les remet
  // à zéro avant de chercher un dealer et des blinds valides.
  const players = state.players.map((p) => ({
    ...p,
    status: canPlayNextHand(p) ? ("active" as const) : ("eliminated" as const),
  }));

  if (players.filter(canPlayNextHand).length < 2) {
    return {
      state: {
        ...state,
        phase: "waiting",
        communityCards: [],
        players: players.map((p) => ({ ...p, hand: [], currentBet: 0 })),
      },
    };
  }

  const keepDealer = !rotateDealer && players[state.dealerIndex]?.status === "active";
  const dealerIndex = keepDealer ? state.dealerIndex : getNextDealerIndex(state.dealerIndex, players);
  return progressHand(startHand({ ...state, players, dealerIndex }));
}

/**
 * Assoit un joueur à la table, ou lui rend sa place et son tapis s'il revient. Démarre
 * automatiquement une main si la table attendait des joueurs.
 */
export function addPlayerToTable(tableId: string, playerId: string, name: string): ApplyActionResult {
  let state = getOrCreateTable(tableId);

  const seated = state.players.find((p) => p.id === playerId);
  if (seated) {
    // Parti avec des jetons : il rejoue dès la prochaine main. Ruiné : il reste spectateur.
    if (seated.status === "eliminated" && seated.chips > 0) {
      const players = state.players.map((p) =>
        p.id === playerId ? { ...p, status: "waiting" as const, hand: [] } : p
      );
      state = { ...state, players };
    }
  } else {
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

  const outcome = state.phase === "waiting" ? dealOrWait(state, false) : { state };
  setTable(tableId, outcome.state);
  return outcome;
}

/**
 * Démarre la main suivante avec rotation du dealer. Rend null si la main précédente n'est
 * pas terminée : un double appel ne doit jamais écraser une main en cours.
 */
export function startNextHand(tableId: string): ApplyActionResult | null {
  const state = tables.get(tableId);
  if (state?.phase !== "showdown") return null;

  const outcome = dealOrWait(state, true);
  setTable(tableId, outcome.state);
  return outcome;
}

export function validatePlayerAction(tableId: string, playerId: string, action: PlayerAction): ActionResult {
  const state = tables.get(tableId);
  if (!state) return { valid: false, error: "Table closed" };
  return validateAction(state, playerId, action);
}

export function applyPlayerAction(tableId: string, playerId: string, action: PlayerAction): ApplyActionResult {
  const state = getOrCreateTable(tableId);
  const { state: nextState, handResult } = applyAction(state, playerId, action);
  setTable(tableId, nextState);
  return { state: nextState, handResult };
}

/**
 * Retire un joueur (départ explicite, ou déconnexion sans retour). S'il était encore en lice dans
 * la main en cours, on le force au statut "eliminated" et on referme le tour de mise
 * si besoin — sans passer par validateAction (une déconnexion n'attend pas son tour).
 */
export function removePlayer(tableId: string, playerId: string): ApplyActionResult | null {
  const state = tables.get(tableId);
  if (!state) return null;

  const playerIndex = state.players.findIndex((p) => p.id === playerId);
  if (playerIndex === -1) return { state };

  const wasInHand =
    state.players[playerIndex].status === "active" || state.players[playerIndex].status === "all-in";
  const players = state.players.map((p, i) =>
    i === playerIndex ? { ...p, status: "eliminated" as const } : p
  );
  const next: ServerGameState = { ...state, players };

  if (!wasInHand || state.phase === "waiting" || state.phase === "showdown") {
    setTable(tableId, next);
    return { state: next };
  }

  const outcome = progressHand(next);
  // Personne d'autre n'est concerné : on passe seulement la parole si c'était son tour.
  if (outcome.state === next && next.currentPlayerIndex === playerIndex) {
    outcome.state = { ...next, currentPlayerIndex: getNextToAct(next.players, playerIndex) };
  }

  setTable(tableId, outcome.state);
  return outcome;
}
