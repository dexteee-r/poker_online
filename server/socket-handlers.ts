import type { Server, Socket } from "socket.io";
import { getBetToMatch } from "../src/lib/poker/bets";
import { SOCKET_EVENTS } from "../src/lib/socket/events";
import type { GameOutcome, GameState, JoinRejection, PlayerAction, ServerGameState } from "../src/lib/types/game";
import type { ApplyActionResult } from "../src/lib/poker/game-state";
import { MAX_SOCKETS_PER_PLAYER, NEXT_HAND_DELAY_MS, RECONNECT_GRACE_MS, SHOWDOWN_DELAY_MS, TURN_TIME_OVERRIDE_MS } from "./config";
import { parseTableSettings } from "../src/lib/poker/table-settings";
import { acceptedScore, chipsForScore } from "../src/lib/minigame/rules";
import type { MinigameResult, SeatNotice } from "../src/lib/types/game";
import {
  applyPlayerAction,
  beginStart,
  closeTableIfAbandoned,
  concludeGame,
  getHostId,
  getTable,
  joinTable,
  launchGame,
  listTables,
  rebuyOffer,
  rebuyPlayer,
  removePlayer,
  reopenLobby,
  startNextHand,
  validatePlayerAction,
} from "./table-manager";

/** Enregistrement des parties (base de données en vrai, en mémoire dans les tests). */
export interface GameLedger {
  openGame(tableName: string, playerIds: string[], buyIn: number): Promise<{ gameId: string; paidIds: string[] } | null>;
  settleGame(outcome: GameOutcome): Promise<void>;
  cancelGame(gameId: string): Promise<void>;
}
let ledger: GameLedger;

/** Joueur à qui appartient un jeton de session, ou null s'il n'est pas (ou plus) valable. */
export type Authenticate = (token: string) => Promise<{ sub: string; name: string } | null>;

// Le nom arrive du réseau et s'affiche chez tous les joueurs du Lobby.
const TABLE_ID_PATTERN = /^[\w-]{1,40}$/;

// Un seul timer de tour actif par table. `turn` identifie la décision attendue.
const turnTimers = new Map<string, { timer: NodeJS.Timeout; turn: string; endsAt: number }>();

// Joueurs déconnectés qui peuvent encore revenir, par "table:joueur".
const graceTimers = new Map<string, NodeJS.Timeout>();

// GAME-3 : courses du mini-jeu, par "table:joueur". Le début est noté ici : le score reçu
// ne peut pas dépasser ce que la durée réelle de la course permet.
const minigameRuns = new Map<string, { startedAt: number | null; best: number }>();

function clearMinigameRuns(tableId: string): void {
  for (const key of minigameRuns.keys()) if (key.startsWith(`${tableId}:`)) minigameRuns.delete(key);
}

// LOBBY-1 : les pages Lobby ouvertes reçoivent la liste des tables à chaque changement.
const LOBBY_ROOM = "lobby";
/** Regroupe les changements rapprochés (une main produit plusieurs états par seconde). */
const LOBBY_UPDATE_DELAY_MS = 200;
let lobbyTimer: NodeJS.Timeout | null = null;

/** Envoie la liste des tables aux pages Lobby ouvertes (quelques Ko, au plus 5 fois par seconde). */
function scheduleLobbyUpdate(io: Server): void {
  if (lobbyTimer) return;
  lobbyTimer = setTimeout(() => {
    lobbyTimer = null;
    void io.in(LOBBY_ROOM).fetchSockets().then((sockets) => {
      for (const s of sockets) s.emit(SOCKET_EVENTS.TABLES_UPDATE, listTables(s.data.userId as string));
    });
  }, LOBBY_UPDATE_DELAY_MS);
}

const turnLimitMs = (state: ServerGameState) => TURN_TIME_OVERRIDE_MS ?? state.settings.turnSeconds * 1000;

function parseCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  const match = header
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${name}=`));
  if (!match) return undefined;
  try {
    return decodeURIComponent(match.slice(name.length + 1));
  } catch {
    return undefined; // cookie mal formé : traité comme absent
  }
}

/**
 * Vue de l'état filtrée pour un joueur donné : jamais les cartes des adversaires,
 * jamais les champs internes serveur (deck, etc.) — cf. SEC-1.
 */
function toClientState(state: ServerGameState, forPlayerId: string): GameState {
  const turnTimer = turnTimers.get(state.id);
  // Allowlist explicite des champs publics (plutôt qu'exclure les champs serveur) :
  // un futur champ ajouté à ServerGameState reste privé par défaut, pas fuité par erreur.
  return {
    id: state.id,
    stage: state.stage,
    hostId: getHostId(state),
    phase: state.phase,
    communityCards: state.communityCards,
    pot: state.pot,
    currentPlayerIndex: state.currentPlayerIndex,
    dealerIndex: state.dealerIndex,
    smallBlind: state.smallBlind,
    bigBlind: state.bigBlind,
    minimumRaise: state.minimumRaise,
    history: state.history,
    settings: state.settings,
    turn: turnTimer ? { endsInMs: Math.max(0, turnTimer.endsAt - Date.now()), limitMs: turnLimitMs(state) } : null,
    rebuy: rebuyOffer(state, forPlayerId),
    players: state.players.map((p) => (p.id === forPlayerId ? p : { ...p, hand: [] })),
  };
}

async function broadcastTableState(io: Server, tableId: string, state: ServerGameState): Promise<void> {
  scheduleTurnTimer(io, tableId, state); // avant l'envoi : l'état contient le temps restant
  scheduleLobbyUpdate(io);
  const room = `table:${tableId}`;
  const sockets = await io.in(room).fetchSockets();
  for (const s of sockets) {
    s.emit(SOCKET_EVENTS.GAME_STATE_UPDATE, toClientState(state, s.data.userId as string));
  }
}

function scheduleNextHand(io: Server, tableId: string, delayMs: number): void {
  setTimeout(() => {
    const next = startNextHand(tableId);
    if (next && !endTableIfOver(io, tableId)) void publishOutcome(io, tableId, next);
  }, delayMs);
}

/**
 * Diffuse le résultat d'un changement d'état : nouvel état filtré (WS-2 / SEC-1), puis
 * résultat de la main s'il y en a un (WS-6), et programmation de la main suivante.
 */
async function publishOutcome(io: Server, tableId: string, outcome: ApplyActionResult): Promise<void> {
  await broadcastTableState(io, tableId, outcome.state);
  if (outcome.handResult) {
    io.to(`table:${tableId}`).emit(SOCKET_EVENTS.HAND_RESULT, outcome.handResult);
    const cardsShown = outcome.handResult.revealedHands.length > 0;
    scheduleNextHand(io, tableId, cardsShown ? SHOWDOWN_DELAY_MS : NEXT_HAND_DELAY_MS);
  }
}

function clearTurnTimer(tableId: string): void {
  clearTimeout(turnTimers.get(tableId)?.timer);
  turnTimers.delete(tableId);
}

/**
 * Arme le timer de tour pour l'état donné — appelé à chaque broadcast. Si c'est toujours
 * la même décision qui est attendue (ex: un joueur a rafraîchi sa page), le timer en cours
 * continue : sinon, rafraîchir donnerait du temps de réflexion illimité.
 */
function scheduleTurnTimer(io: Server, tableId: string, state: ServerGameState): void {
  const isBettingPhase = state.phase !== "waiting" && state.phase !== "showdown";
  const player = state.players[state.currentPlayerIndex];
  if (!isBettingPhase || !player) {
    clearTurnTimer(tableId);
    return;
  }

  const turn = `${state.phase}:${player.id}:${state.actedThisRound.length}`;
  if (turnTimers.get(tableId)?.turn === turn) return;

  clearTurnTimer(tableId);
  const limitMs = turnLimitMs(state);
  const timer = setTimeout(() => {
    turnTimers.delete(tableId);
    void handleTurnTimeout(io, tableId, player.id);
  }, limitMs);
  turnTimers.set(tableId, { timer, turn, endsAt: Date.now() + limitMs });
}

/**
 * Fold automatique s'il y a une mise à suivre, check sinon — pour ne pas défavoriser
 * un joueur qui aurait simplement pu checker gratuitement.
 */
async function handleTurnTimeout(io: Server, tableId: string, expectedPlayerId: string): Promise<void> {
  const state = getTable(tableId);
  if (!state || state.phase === "waiting" || state.phase === "showdown") return;

  const actingPlayer = state.players[state.currentPlayerIndex];
  if (!actingPlayer || actingPlayer.id !== expectedPlayerId) return; // état déjà passé à autre chose

  const toCall = getBetToMatch(state) - actingPlayer.currentBet;
  const action: PlayerAction = toCall > 0 ? { type: "fold" } : { type: "check" };

  await publishOutcome(io, tableId, applyPlayerAction(tableId, actingPlayer.id, action));
}

/** Vrai si le joueur a encore au moins une connexion (onglet) ouverte sur cette table. */
function isPresent(io: Server, tableId: string, userId: string): boolean {
  const socketIds = io.sockets.adapter.rooms.get(`table:${tableId}`) ?? [];
  return [...socketIds].some((id) => io.sockets.sockets.get(id)?.data.userId === userId);
}

function cancelGrace(tableId: string, userId: string): void {
  const key = `${tableId}:${userId}`;
  clearTimeout(graceTimers.get(key));
  graceTimers.delete(key);
}

/** Ferme la table si la partie est finie ou si tout le monde est parti, et annonce le bilan. */
function endTableIfOver(io: Server, tableId: string): boolean {
  const outcome = concludeGame(tableId);
  if (!outcome && !closeTableIfAbandoned(tableId)) return false;

  clearTurnTimer(tableId);
  scheduleLobbyUpdate(io); // la table disparaît du Lobby
  clearMinigameRuns(tableId); // gains pas encore rachetés : perdus avec la partie
  // Détacher tout de suite : une nouvelle table du même nom peut ouvrir pendant l'enregistrement.
  const room = `table:${tableId}`;
  const present = [...(io.sockets.adapter.rooms.get(room) ?? [])].flatMap((id) => io.sockets.sockets.get(id) ?? []);
  for (const socket of present) {
    socket.data.tableId = undefined;
    void socket.leave(room);
  }
  if (outcome) void announceGameOver(outcome, present);
  return true;
}

async function announceGameOver(outcome: GameOutcome, present: Socket[]): Promise<void> {
  try {
    await ledger.settleGame(outcome); // avant l'annonce : le client relit son solde à ce moment-là
  } catch (error) {
    // La partie reste "playing" en base : les mises seront remboursées au prochain démarrage.
    console.error(`Partie ${outcome.gameId} non enregistrée`, error);
  }
  present.forEach((socket) => socket.emit(SOCKET_EVENTS.GAME_OVER, outcome));
}

/** Prélève les mises puis distribue la première main. */
async function handleStart(io: Server, socket: Socket): Promise<void> {
  const tableId = socket.data.tableId as string | undefined;
  if (!tableId) return;

  const start = beginStart(tableId, socket.data.userId as string);
  if ("error" in start) {
    socket.emit(SOCKET_EVENTS.ERROR, { message: start.error });
    return;
  }

  let game: Awaited<ReturnType<GameLedger["openGame"]>>;
  try {
    game = await ledger.openGame(tableId, start.playerIds, start.buyIn);
  } catch (error) {
    console.error(`Lancement impossible pour la table ${tableId}`, error);
    const lobby = reopenLobby(tableId);
    if (lobby) await broadcastTableState(io, tableId, lobby);
    socket.emit(SOCKET_EVENTS.ERROR, { message: "Impossible de lancer la partie, réessaie." });
    return;
  }

  if (!game) {
    const lobby = reopenLobby(tableId);
    if (lobby) await broadcastTableState(io, tableId, lobby);
    socket.emit(SOCKET_EVENTS.ERROR, { message: "Pas assez de joueurs avec un solde suffisant." });
    return;
  }

  const outcome = launchGame(tableId, game.gameId, game.paidIds);
  if (!outcome) {
    await ledger.cancelGame(game.gameId); // tout le monde est parti pendant le prélèvement
    return;
  }
  const unpaid = start.playerIds.filter((id) => !game.paidIds.includes(id));
  ejectPlayers(io, tableId, unpaid, "insufficient_chips");
  if (!endTableIfOver(io, tableId)) await publishOutcome(io, tableId, outcome);
}

function ejectPlayers(io: Server, tableId: string, playerIds: string[], reason: JoinRejection): void {
  const room = `table:${tableId}`;
  for (const id of [...(io.sockets.adapter.rooms.get(room) ?? [])]) {
    const socket = io.sockets.sockets.get(id);
    if (!socket || !playerIds.includes(socket.data.userId)) continue;
    socket.data.tableId = undefined;
    void socket.leave(room);
    socket.emit(SOCKET_EVENTS.JOIN_REJECTED, { reason });
  }
}

/** GAME-3 : début d'une course. Seul un joueur qui a droit au rachat peut jouer. */
function handleMinigameStart(socket: Socket): void {
  const tableId = socket.data.tableId as string | undefined;
  const state = tableId ? getTable(tableId) : undefined;
  if (!tableId || !state || !rebuyOffer(state, socket.data.userId as string)) return;
  const key = `${tableId}:${socket.data.userId}`;
  minigameRuns.set(key, { startedAt: Date.now(), best: minigameRuns.get(key)?.best ?? 0 });
}

/** GAME-3 : fin d'une course. Le score est borné par sa durée ; une course ne compte qu'une fois. */
function handleMinigameScore(socket: Socket, claimed: unknown): void {
  const tableId = socket.data.tableId as string | undefined;
  const state = tableId ? getTable(tableId) : undefined;
  const run = tableId && minigameRuns.get(`${tableId}:${socket.data.userId}`);
  if (!state || !run || run.startedAt === null) return;

  const score = acceptedScore(claimed, Date.now() - run.startedAt);
  run.startedAt = null;
  run.best = Math.max(run.best, score);
  const result: MinigameResult = { score, best: run.best, chips: chipsForScore(run.best, state.settings.buyIn) };
  socket.emit(SOCKET_EVENTS.MINIGAME_RESULT, result);
}

/** GAME-3 : retour à table avec les jetons du meilleur score. */
async function handleRebuy(io: Server, socket: Socket): Promise<void> {
  const tableId = socket.data.tableId as string | undefined;
  const userId = socket.data.userId as string;
  const state = tableId ? getTable(tableId) : undefined;
  if (!tableId || !state) return;

  const key = `${tableId}:${userId}`;
  const chips = chipsForScore(minigameRuns.get(key)?.best ?? 0, state.settings.buyIn);
  const next = rebuyPlayer(tableId, userId, chips);
  if ("error" in next) {
    socket.emit(SOCKET_EVENTS.ERROR, { message: next.error });
    return;
  }
  minigameRuns.delete(key);
  await broadcastTableState(io, tableId, next);
}

async function vacateSeat(io: Server, tableId: string, userId: string): Promise<void> {
  cancelGrace(tableId, userId);
  const name = getTable(tableId)?.players.find((p) => p.id === userId)?.name;
  const outcome = removePlayer(tableId, userId);
  if (!outcome) return;

  if (endTableIfOver(io, tableId)) return;
  await publishOutcome(io, tableId, outcome);
  io.to(`table:${tableId}`).emit(SOCKET_EVENTS.PLAYER_LEFT, { playerId: userId, name } satisfies SeatNotice);
}

/** Départ volontaire : la place est libérée tout de suite, sauf si un autre onglet joue encore. */
async function handleLeave(io: Server, socket: Socket): Promise<void> {
  const tableId = socket.data.tableId as string | undefined;
  const userId = socket.data.userId as string;
  if (!tableId) return;

  socket.data.tableId = undefined; // le "disconnect" qui suit n'a plus rien à faire
  void socket.leave(`table:${tableId}`);
  if (!isPresent(io, tableId, userId)) await vacateSeat(io, tableId, userId);
}

/**
 * ENGINE-9 : connexion perdue (réseau, page rafraîchie). Le joueur garde sa place pendant
 * RECONNECT_GRACE_MS ; si son tour arrive, le timer de tour joue pour lui.
 */
function handleDisconnect(io: Server, socket: Socket): void {
  const tableId = socket.data.tableId as string | undefined;
  const userId = socket.data.userId as string;
  if (!tableId || isPresent(io, tableId, userId)) return;

  startGrace(io, tableId, userId);
}

function startGrace(io: Server, tableId: string, userId: string): void {
  cancelGrace(tableId, userId);
  const timer = setTimeout(() => {
    // All-in, il n'a plus de décision à prendre : il garde ses chances jusqu'au showdown.
    const player = getTable(tableId)?.players.find((p) => p.id === userId);
    if (player?.status === "all-in") startGrace(io, tableId, userId);
    else void vacateSeat(io, tableId, userId);
  }, RECONNECT_GRACE_MS);
  graceTimers.set(`${tableId}:${userId}`, timer);
}

export function registerSocketHandlers(io: Server, gameLedger: GameLedger, authenticate: Authenticate): void {
  ledger = gameLedger;

  // WS-1 : authentifie la connexion via le cookie de session (même JWT que les API routes).
  io.use(async (socket, next) => {
    const token = parseCookie(socket.handshake.headers.cookie, "session");
    const player = token ? await authenticate(token).catch(() => null) : null;
    if (!player) {
      next(new Error("Unauthorized"));
      return;
    }
    socket.data.userId = player.sub;
    socket.data.userName = player.name;
    next();
  });

  io.on("connection", (socket: Socket) => {
    const sameUser = [...io.sockets.sockets.values()].filter((s) => s.data.userId === socket.data.userId);
    if (sameUser.length > MAX_SOCKETS_PER_PLAYER) {
      socket.disconnect(true);
      return;
    }

    socket.on(SOCKET_EVENTS.JOIN_TABLE, async (payload?: { tableId?: unknown; settings?: unknown }) => {
      const tableId = payload?.tableId;
      if (typeof tableId !== "string" || !TABLE_ID_PATTERN.test(tableId)) {
        socket.emit(SOCKET_EVENTS.JOIN_REJECTED, { reason: "invalid_name" satisfies JoinRejection });
        return;
      }
      const room = `table:${tableId}`;
      // Réglages invalides : ceux par défaut. Ils ne servent que si la table n'existe pas encore.
      const settings = parseTableSettings(payload?.settings) ?? undefined;
      // WS-4 : un retour après une coupure (page rafraîchie) n'est pas annoncé comme une arrivée.
      const wasSeated = getTable(tableId)?.players.some((p) => p.id === socket.data.userId) ?? false;
      const state = joinTable(tableId, socket.data.userId as string, socket.data.userName as string, settings);
      if (typeof state === "string") {
        socket.emit(SOCKET_EVENTS.JOIN_REJECTED, { reason: state });
        return;
      }
      // Aucun `await` avant d'être assis : un autre message du même client pourrait
      // s'intercaler et laisser un joueur fantôme. (join est synchrone, adapter en mémoire.)
      if (socket.data.tableId !== tableId) void handleLeave(io, socket);
      socket.data.tableId = tableId;
      void socket.join(room);
      void socket.leave(LOBBY_ROOM);
      cancelGrace(tableId, socket.data.userId as string);

      await broadcastTableState(io, tableId, state);
      if (!wasSeated) {
        socket.to(room).emit(SOCKET_EVENTS.PLAYER_JOINED, {
          playerId: socket.data.userId,
          name: socket.data.userName,
        } satisfies SeatNotice);
      }
    });

    socket.on(SOCKET_EVENTS.START_GAME, () => {
      handleStart(io, socket).catch((error) => console.error("Lancement de partie en erreur", error));
    });

    // WS-3 : réception d'une action joueur -> validation/application via game-state.ts.
    socket.on(SOCKET_EVENTS.PLAYER_ACTION, async (action: PlayerAction) => {
      const tableId = socket.data.tableId as string | undefined;
      const userId = socket.data.userId as string | undefined;
      if (!tableId || !userId) return;

      const validation = validatePlayerAction(tableId, userId, action);
      if (!validation.valid) {
        socket.emit(SOCKET_EVENTS.ERROR, { message: validation.error });
        return;
      }

      await publishOutcome(io, tableId, applyPlayerAction(tableId, userId, action));
    });

    socket.on(SOCKET_EVENTS.MINIGAME_START, () => handleMinigameStart(socket));
    socket.on(SOCKET_EVENTS.MINIGAME_SCORE, (payload?: { score?: unknown }) => handleMinigameScore(socket, payload?.score));
    socket.on(SOCKET_EVENTS.MINIGAME_REBUY, () => {
      handleRebuy(io, socket).catch((error) => console.error("Rachat en erreur", error));
    });

    // LOBBY-1 : liste des tables, puis mises à jour envoyées d'office tant que la page est ouverte.
    socket.on(SOCKET_EVENTS.LIST_TABLES, () => {
      if (!socket.data.tableId) void socket.join(LOBBY_ROOM);
      socket.emit(SOCKET_EVENTS.TABLES_UPDATE, listTables(socket.data.userId as string));
    });

    socket.on(SOCKET_EVENTS.LEAVE_TABLE, () => {
      void handleLeave(io, socket);
    });

    socket.on("disconnect", (reason) => {
      // Le client a fermé lui-même : c'est un départ. Il ne suffit pas d'écouter LEAVE_TABLE,
      // Socket.io jette ce message quand la fermeture arrive juste derrière.
      if (reason === "client namespace disconnect") void handleLeave(io, socket);
      else handleDisconnect(io, socket);
    });
  });
}
