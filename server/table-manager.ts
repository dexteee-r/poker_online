import { DEFAULT_TABLE_SETTINGS, type TableSettings } from "../src/lib/poker/table-settings";
import type { GameOutcome, JoinRejection, Player, ServerGameState, TableSummary } from "../src/lib/types/game";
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
import type { PlayerAction, ActionResult, RebuyOffer } from "../src/lib/types/game";
import { MAX_REBUYS, rebuyCap } from "../src/lib/minigame/rules";

// État en mémoire, un seul process. Redémarrer le serveur vide les tables ; les mises des parties
// coupées sont alors remboursées (voir cancelInterruptedGames dans ledger.ts).
const tables = new Map<string, ServerGameState>();

function createTable(tableId: string, settings: TableSettings): ServerGameState {
  return {
    id: tableId,
    stage: "lobby",
    gameId: null,
    lastStandingId: null,
    phase: "waiting",
    players: [],
    communityCards: [],
    pot: 0,
    currentPlayerIndex: 0,
    dealerIndex: 0,
    smallBlind: settings.smallBlind,
    bigBlind: settings.bigBlind,
    minimumRaise: settings.bigBlind,
    deck: [],
    lastRaiseAmount: settings.bigBlind,
    lastAggressorIndex: -1,
    actedThisRound: [],
    committed: [],
    history: [],
    settings,
  };
}

export function getTable(tableId: string): ServerGameState | undefined {
  return tables.get(tableId);
}

/** `settings` ne compte que pour une nouvelle table : ceux qui arrivent ensuite ne changent rien. */
export function getOrCreateTable(tableId: string, settings = DEFAULT_TABLE_SETTINGS): ServerGameState {
  let table = tables.get(tableId);
  if (!table) {
    table = createTable(tableId, settings);
    tables.set(tableId, table);
  }
  return table;
}

function setTable(tableId: string, state: ServerGameState): void {
  tables.set(tableId, state);
}

/** Ferme une salle d'attente que tout le monde a quittée. */
export function closeTableIfAbandoned(tableId: string): boolean {
  const state = tables.get(tableId);
  if (!state || state.players.some((p) => p.status !== "eliminated")) return false;
  return tables.delete(tableId);
}

/**
 * Termine la partie s'il reste au plus un joueur en lice : rend le bilan et ferme la table.
 * Le gagnant est le dernier joueur en lice ; partir avant la fin compte comme une défaite,
 * mais chacun repart avec les jetons qu'il lui reste.
 */
export function concludeGame(tableId: string): GameOutcome | null {
  const state = tables.get(tableId);
  if (state?.stage !== "playing" || !state.gameId) return null;

  const everyoneLeft = state.players.every((p) => p.status === "eliminated");
  if (state.phase !== "waiting" && !everyoneLeft) return null;

  const winnerId = state.players.find(canPlayNextHand)?.id ?? state.lastStandingId;
  tables.delete(tableId);
  return {
    gameId: state.gameId,
    buyIn: state.settings.buyIn,
    winnerId,
    results: state.players.map((p) => ({
      playerId: p.id,
      name: p.name,
      finalChips: p.chips,
      result: p.id === winnerId ? "win" : "loss",
    })),
  };
}

/**
 * LOBBY-1 : instantané des tables ouvertes, pour la liste affichée dans le Lobby.
 */
export function listTables(forPlayerId: string): TableSummary[] {
  return Array.from(tables.entries()).map(([id, state]) => ({
    id,
    playerCount: state.players.filter((p) => p.status !== "eliminated").length,
    stage: state.stage,
    isSeated: state.players.some((p) => p.id === forPlayerId),
    settings: state.settings,
  }));
}

/**
 * Lance une main si au moins 2 joueurs ont des jetons. Sinon la partie est finie : phase
 * "waiting", à conclure avec `concludeGame`.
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
 * Assoit un joueur dans la salle d'attente, ou lui rend sa place et son tapis s'il revient.
 * Rend le motif du refus si la partie est lancée sans lui (pas de retardataires) ou si la table
 * est pleine.
 */
export function joinTable(
  tableId: string,
  playerId: string,
  name: string,
  settings?: TableSettings
): ServerGameState | JoinRejection {
  let state = getOrCreateTable(tableId, settings);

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
    if (state.stage !== "lobby") return "in_progress";
    if (state.players.length >= state.settings.maxPlayers) return "table_full";
    const newPlayer: Player = {
      id: playerId,
      name,
      chips: state.settings.buyIn,
      status: "waiting",
      hand: [],
      currentBet: 0,
      seatIndex: state.players.length,
    };
    state = { ...state, players: [...state.players, newPlayer] };
  }

  setTable(tableId, state);
  return state;
}

/** Dans la salle d'attente, le premier arrivé encore présent lance la partie. */
export function getHostId(state: ServerGameState): string | null {
  return state.stage === "lobby" ? (state.players[0]?.id ?? null) : null;
}

/**
 * Bloque la table le temps de prélever les mises (opération asynchrone) : plus personne ne
 * peut s'asseoir. À suivre de `launchGame` ou `reopenLobby`.
 */
export function beginStart(tableId: string, playerId: string): { playerIds: string[]; buyIn: number } | { error: string } {
  const state = tables.get(tableId);
  if (state?.stage !== "lobby") return { error: "La partie est déjà lancée." };
  if (getHostId(state) !== playerId) return { error: "Seul le créateur de la table peut lancer la partie." };
  if (state.players.length < 2) return { error: "Il faut au moins 2 joueurs." };

  setTable(tableId, { ...state, stage: "starting" });
  return { playerIds: state.players.map((p) => p.id), buyIn: state.settings.buyIn };
}

/** Lance la partie avec les joueurs qui ont payé. Null si la table a fermé entre-temps. */
export function launchGame(tableId: string, gameId: string, paidIds: string[]): ApplyActionResult | null {
  const state = tables.get(tableId);
  if (state?.stage !== "starting") return null;

  const players = reseat(state.players.filter((p) => paidIds.includes(p.id)));
  const outcome = dealOrWait({ ...state, stage: "playing", gameId, players }, false);
  setTable(tableId, outcome.state);
  return outcome;
}

/** Lancement impossible : la salle d'attente rouvre, sans ceux qui sont partis entre-temps. */
export function reopenLobby(tableId: string): ServerGameState | null {
  const state = tables.get(tableId);
  if (state?.stage !== "starting") return null;

  const players = reseat(state.players.filter((p) => p.status !== "eliminated"));
  const next: ServerGameState = { ...state, stage: "lobby", players };
  setTable(tableId, next);
  return next;
}

/** Le moteur suppose que l'index d'un joueur est son siège. */
/** GAME-3 : un joueur ruiné, en pleine partie, qui n'a pas encore utilisé ses rachats. */
export function rebuyOffer(state: ServerGameState, playerId: string): RebuyOffer | null {
  const player = state.players.find((p) => p.id === playerId);
  // À l'abattage, le perdant d'un tapis garde son statut jusqu'à la main suivante.
  const handOver = player?.status === "eliminated" || state.phase === "showdown" || state.phase === "waiting";
  const ruined = player !== undefined && player.chips === 0 && handOver;
  if (state.stage !== "playing" || !ruined || (state.rebuys?.[playerId] ?? 0) >= MAX_REBUYS) return null;
  return { cap: rebuyCap(state.settings.buyIn), minimum: state.bigBlind };
}

/**
 * Remet un joueur ruiné à table avec les jetons gagnés au mini-jeu. Il rejoue à la main
 * suivante. Rend le motif du refus si le rachat n'est pas permis.
 */
export function rebuyPlayer(tableId: string, playerId: string, chips: number): ServerGameState | { error: string } {
  const state = tables.get(tableId);
  const offer = state && rebuyOffer(state, playerId);
  if (!state || !offer) return { error: "Rachat impossible : la partie est finie ou ton rachat est déjà utilisé." };
  if (!Number.isInteger(chips) || chips < offer.minimum) {
    return { error: `Il faut au moins ${offer.minimum} jetons pour revenir. Rejoue pour faire mieux.` };
  }

  const players = state.players.map((p) =>
    p.id === playerId ? { ...p, chips: Math.min(chips, offer.cap), status: "waiting" as const, hand: [], currentBet: 0 } : p
  );
  const rebuys = { ...state.rebuys, [playerId]: (state.rebuys?.[playerId] ?? 0) + 1 };
  const next = { ...state, players, rebuys };
  setTable(tableId, next);
  return next;
}

function reseat(players: Player[]): Player[] {
  return players.map((p, seatIndex) => ({ ...p, seatIndex }));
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
  if (!state) return { valid: false, error: "La table est fermée." };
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

  // Salle d'attente : rien n'est misé, la place est simplement libérée.
  if (state.stage === "lobby") {
    const next = { ...state, players: reseat(state.players.filter((p) => p.id !== playerId)) };
    setTable(tableId, next);
    return { state: next };
  }

  const inContention = state.players.filter(canPlayNextHand);
  const lastStandingId =
    inContention.length === 1 && inContention[0].id === playerId ? playerId : state.lastStandingId;

  const wasInHand =
    state.players[playerIndex].status === "active" || state.players[playerIndex].status === "all-in";
  const players = state.players.map((p, i) =>
    i === playerIndex ? { ...p, status: "eliminated" as const } : p
  );
  const next: ServerGameState = { ...state, players, lastStandingId };

  if (!wasInHand || state.phase === "waiting" || state.phase === "showdown") {
    setTable(tableId, next);
    return { state: next };
  }

  next.history = [...state.history, { type: "leave", playerId }];
  const outcome = progressHand(next);
  // Personne d'autre n'est concerné : on passe seulement la parole si c'était son tour.
  if (outcome.state === next && next.currentPlayerIndex === playerIndex) {
    outcome.state = { ...next, currentPlayerIndex: getNextToAct(next.players, playerIndex) };
  }

  setTable(tableId, outcome.state);
  return outcome;
}
