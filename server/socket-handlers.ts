import type { Server, Socket } from "socket.io";
import { verifyToken } from "../src/lib/auth/jwt";
import { getHighestBet } from "../src/lib/poker/bets";
import { SOCKET_EVENTS } from "../src/lib/socket/events";
import type { GameState, PlayerAction, ServerGameState } from "../src/lib/types/game";
import type { ApplyActionResult } from "../src/lib/poker/game-state";
import { NEXT_HAND_DELAY_MS, RECONNECT_GRACE_MS, TURN_TIME_LIMIT_MS } from "./config";
import {
  addPlayerToTable,
  applyPlayerAction,
  closeTableIfAbandoned,
  getTable,
  listTables,
  removePlayer,
  startNextHand,
  validatePlayerAction,
} from "./table-manager";

// Un seul timer de tour actif par table. `turn` identifie la décision attendue.
const turnTimers = new Map<string, { timer: NodeJS.Timeout; turn: string }>();

// Joueurs déconnectés qui peuvent encore revenir, par "table:joueur".
const graceTimers = new Map<string, NodeJS.Timeout>();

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
  // Allowlist explicite des champs publics (plutôt qu'exclure les champs serveur) :
  // un futur champ ajouté à ServerGameState reste privé par défaut, pas fuité par erreur.
  return {
    id: state.id,
    phase: state.phase,
    communityCards: state.communityCards,
    pot: state.pot,
    currentPlayerIndex: state.currentPlayerIndex,
    dealerIndex: state.dealerIndex,
    smallBlind: state.smallBlind,
    bigBlind: state.bigBlind,
    minimumRaise: state.minimumRaise,
    players: state.players.map((p) => (p.id === forPlayerId ? p : { ...p, hand: [] })),
  };
}

async function broadcastTableState(io: Server, tableId: string, state: ServerGameState): Promise<void> {
  const room = `table:${tableId}`;
  const sockets = await io.in(room).fetchSockets();
  for (const s of sockets) {
    s.emit(SOCKET_EVENTS.GAME_STATE_UPDATE, toClientState(state, s.data.userId as string));
  }
  scheduleTurnTimer(io, tableId, state);
}

function scheduleNextHand(io: Server, tableId: string): void {
  setTimeout(() => {
    const next = startNextHand(tableId);
    if (next && !closeIfAbandoned(io, tableId)) void publishOutcome(io, tableId, next);
  }, NEXT_HAND_DELAY_MS);
}

/**
 * Diffuse le résultat d'un changement d'état : nouvel état filtré (WS-2 / SEC-1), puis
 * résultat de la main s'il y en a un (WS-6), et programmation de la main suivante.
 */
async function publishOutcome(io: Server, tableId: string, outcome: ApplyActionResult): Promise<void> {
  await broadcastTableState(io, tableId, outcome.state);
  if (outcome.handResult) {
    io.to(`table:${tableId}`).emit(SOCKET_EVENTS.HAND_RESULT, outcome.handResult);
    scheduleNextHand(io, tableId);
  }
}

function clearTurnTimer(tableId: string): void {
  clearTimeout(turnTimers.get(tableId)?.timer);
  turnTimers.delete(tableId);
}

/**
 * Arme le timer de tour pour l'état donné — appelé après chaque broadcast. Si c'est toujours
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
  const timer = setTimeout(() => {
    turnTimers.delete(tableId);
    void handleTurnTimeout(io, tableId, player.id);
  }, TURN_TIME_LIMIT_MS);
  turnTimers.set(tableId, { timer, turn });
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

  const toCall = getHighestBet(state.players) - actingPlayer.currentBet;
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

/** Ferme la table si plus personne n'y joue, et prévient les spectateurs encore présents. */
function closeIfAbandoned(io: Server, tableId: string): boolean {
  if (!closeTableIfAbandoned(tableId)) return false;

  clearTurnTimer(tableId);
  const room = `table:${tableId}`;
  for (const id of io.sockets.adapter.rooms.get(room) ?? []) {
    const spectator = io.sockets.sockets.get(id);
    if (spectator) spectator.data.tableId = undefined;
  }
  io.to(room).emit(SOCKET_EVENTS.TABLE_CLOSED);
  io.in(room).socketsLeave(room);
  return true;
}

async function vacateSeat(io: Server, tableId: string, userId: string): Promise<void> {
  cancelGrace(tableId, userId);
  const outcome = removePlayer(tableId, userId);
  if (!outcome) return;

  if (closeIfAbandoned(io, tableId)) return;
  await publishOutcome(io, tableId, outcome);
  io.to(`table:${tableId}`).emit(SOCKET_EVENTS.PLAYER_LEFT, { playerId: userId });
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

export function registerSocketHandlers(io: Server): void {
  // WS-1 : authentifie la connexion via le cookie de session (même JWT que les API routes).
  io.use(async (socket, next) => {
    const token = parseCookie(socket.handshake.headers.cookie, "session");
    const payload = token ? await verifyToken(token) : null;
    if (!payload) {
      next(new Error("Unauthorized"));
      return;
    }
    socket.data.userId = payload.sub;
    socket.data.userName = payload.name;
    next();
  });

  io.on("connection", (socket: Socket) => {
    socket.on(SOCKET_EVENTS.JOIN_TABLE, async (payload?: { tableId?: unknown }) => {
      const tableId = payload?.tableId;
      if (typeof tableId !== "string" || !tableId) return;
      const room = `table:${tableId}`;
      // Aucun `await` avant d'être assis : un autre message du même client pourrait
      // s'intercaler et laisser un joueur fantôme. (join est synchrone, adapter en mémoire.)
      if (socket.data.tableId !== tableId) void handleLeave(io, socket);
      socket.data.tableId = tableId;
      void socket.join(room);
      cancelGrace(tableId, socket.data.userId as string);

      await publishOutcome(
        io,
        tableId,
        addPlayerToTable(tableId, socket.data.userId as string, socket.data.userName as string)
      );
      socket.to(room).emit(SOCKET_EVENTS.PLAYER_JOINED, {
        playerId: socket.data.userId,
        name: socket.data.userName,
      });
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

    // LOBBY-1 : instantané des tables ouvertes (pas de flux live, le client redemande au besoin).
    socket.on(SOCKET_EVENTS.LIST_TABLES, () => {
      socket.emit(SOCKET_EVENTS.TABLES_UPDATE, listTables());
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
