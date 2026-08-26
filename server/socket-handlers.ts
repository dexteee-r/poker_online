import type { Server, Socket } from "socket.io";
import { verifyToken } from "../src/lib/auth/jwt";
import { getHighestBet } from "../src/lib/poker/game-state";
import { SOCKET_EVENTS } from "../src/lib/socket/events";
import type { GameState, PlayerAction, ServerGameState } from "../src/lib/types/game";
import {
  addPlayerToTable,
  applyPlayerAction,
  getOrCreateTable,
  listTables,
  removePlayer,
  startNextHand,
  validatePlayerAction,
} from "./table-manager";

const NEXT_HAND_DELAY_MS = 4000;
// ENGINE-8 : délai avant fold/check automatique si le joueur dont c'est le tour n'agit pas.
const TURN_TIME_LIMIT_MS = 30000;

// Un seul timer de tour actif par table à la fois (le plus récent annule le précédent).
const turnTimers = new Map<string, NodeJS.Timeout>();

function parseCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  const match = header
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : undefined;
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
    if (next) void broadcastTableState(io, tableId, next);
  }, NEXT_HAND_DELAY_MS);
}

function clearTurnTimer(tableId: string): void {
  const existing = turnTimers.get(tableId);
  if (existing) {
    clearTimeout(existing);
    turnTimers.delete(tableId);
  }
}

/**
 * (Ré)arme le timer de tour pour l'état donné. Annule tout timer précédent pour cette
 * table — appelé après chaque broadcast, donc toujours en phase avec le dernier état connu.
 */
function scheduleTurnTimer(io: Server, tableId: string, state: ServerGameState): void {
  clearTurnTimer(tableId);

  const isBettingPhase = state.phase !== "waiting" && state.phase !== "showdown";
  const player = state.players[state.currentPlayerIndex];
  if (!isBettingPhase || !player) return;

  const expectedPlayerId = player.id;
  const timer = setTimeout(() => {
    turnTimers.delete(tableId);
    void handleTurnTimeout(io, tableId, expectedPlayerId);
  }, TURN_TIME_LIMIT_MS);
  turnTimers.set(tableId, timer);
}

/**
 * Fold automatique s'il y a une mise à suivre, check sinon — pour ne pas défavoriser
 * un joueur qui aurait simplement pu checker gratuitement.
 */
async function handleTurnTimeout(io: Server, tableId: string, expectedPlayerId: string): Promise<void> {
  const state = getOrCreateTable(tableId);
  if (state.phase === "waiting" || state.phase === "showdown") return;

  const actingPlayer = state.players[state.currentPlayerIndex];
  if (!actingPlayer || actingPlayer.id !== expectedPlayerId) return; // état déjà passé à autre chose

  const toCall = getHighestBet(state.players) - actingPlayer.currentBet;
  const action: PlayerAction = toCall > 0 ? { type: "fold" } : { type: "check" };

  const { state: nextState, handResult } = applyPlayerAction(tableId, actingPlayer.id, action);
  await broadcastTableState(io, tableId, nextState);

  if (handResult) {
    io.to(`table:${tableId}`).emit(SOCKET_EVENTS.HAND_RESULT, handResult);
  }
  if (nextState.phase === "showdown") {
    scheduleNextHand(io, tableId);
  }
}

async function handleLeave(io: Server, socket: Socket): Promise<void> {
  const tableId = socket.data.tableId as string | undefined;
  const userId = socket.data.userId as string | undefined;
  if (!tableId || !userId) return;

  const outcome = removePlayer(tableId, userId);
  if (!outcome) return;

  await broadcastTableState(io, tableId, outcome.state);
  socket.to(`table:${tableId}`).emit(SOCKET_EVENTS.PLAYER_LEFT, { playerId: userId });

  if (outcome.handResult) {
    io.to(`table:${tableId}`).emit(SOCKET_EVENTS.HAND_RESULT, outcome.handResult);
  }
  if (outcome.state.phase === "showdown") {
    scheduleNextHand(io, tableId);
  }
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
    socket.on(SOCKET_EVENTS.JOIN_TABLE, async ({ tableId }: { tableId: string }) => {
      if (!tableId) return;
      const room = `table:${tableId}`;
      socket.data.tableId = tableId;
      await socket.join(room);

      const state = addPlayerToTable(tableId, socket.data.userId as string, socket.data.userName as string);
      await broadcastTableState(io, tableId, state);
      socket.to(room).emit(SOCKET_EVENTS.PLAYER_JOINED, {
        playerId: socket.data.userId,
        name: socket.data.userName,
      });

      if (state.phase === "showdown") scheduleNextHand(io, tableId);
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

      const { state: nextState, handResult } = applyPlayerAction(tableId, userId, action);
      // WS-2 / SEC-1 : rebroadcast l'état filtré à toute la table.
      await broadcastTableState(io, tableId, nextState);

      // WS-6 : résultat de main (showdown ou victoire par fold).
      if (handResult) {
        io.to(`table:${tableId}`).emit(SOCKET_EVENTS.HAND_RESULT, handResult);
      }

      if (nextState.phase === "showdown") {
        scheduleNextHand(io, tableId);
      }
    });

    // LOBBY-1 : instantané des tables ouvertes (pas de flux live, le client redemande au besoin).
    socket.on(SOCKET_EVENTS.LIST_TABLES, () => {
      socket.emit(SOCKET_EVENTS.TABLES_UPDATE, listTables());
    });

    socket.on(SOCKET_EVENTS.LEAVE_TABLE, () => {
      void handleLeave(io, socket);
    });

    socket.on("disconnect", () => {
      void handleLeave(io, socket);
    });
  });
}
