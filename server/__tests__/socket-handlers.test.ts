// @vitest-environment node
import { createServer, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { Server } from "socket.io";
import { io as connect, type Socket } from "socket.io-client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { signToken } from "../../src/lib/auth/jwt";
import { SOCKET_EVENTS } from "../../src/lib/socket/events";
import type { GameState, HandResult, TableSummary } from "../../src/lib/types/game";

// Durées raccourcies, lues par server/config.ts au chargement.
vi.hoisted(() => {
  process.env.NEXT_HAND_DELAY_MS = "100";
  process.env.TURN_TIME_LIMIT_MS = "700";
  process.env.RECONNECT_GRACE_MS = "250";
});
import { registerSocketHandlers } from "../socket-handlers";

let http: HttpServer;
let io: Server;
let url: string;
let table: string;
let counter = 0;
let sockets: Socket[] = [];

beforeAll(async () => {
  http = createServer();
  io = new Server(http);
  registerSocketHandlers(io);
  await new Promise<void>((resolve) => http.listen(0, resolve));
  url = `http://localhost:${(http.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await io.close();
});
beforeEach(() => {
  table = `table-${counter++}`;
});
afterEach(() => {
  sockets.forEach((s) => s.disconnect());
  sockets = [];
});

interface Client {
  id: string;
  socket: Socket;
  states: GameState[];
  results: HandResult[];
  errors: string[];
  closed: boolean;
}
const last = (c: Client) => c.states[c.states.length - 1];
const me = (c: Client) => last(c).players.find((p) => p.id === c.id)!;
const seatOf = (c: Client, id: string) => last(c).players.find((p) => p.id === id)!;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = (check: () => unknown, timeout = 2000) => vi.waitFor(() => expect(check()).toBeTruthy(), { timeout, interval: 10 });

/** Coupure subie (réseau, page rafraîchie), à la différence de `socket.disconnect()`. */
const loseConnection = (c: Client) => c.socket.io.engine.close();

async function open(id: string): Promise<Client> {
  const token = await signToken({ sub: id, name: id, email: `${id}@poker.test`, role: "player" });
  const socket = connect(url, { extraHeaders: { cookie: `session=${token}` }, forceNew: true, reconnection: false });
  sockets.push(socket);
  const client: Client = { id, socket, states: [], results: [], errors: [], closed: false };
  socket.on("table_closed", () => (client.closed = true));
  socket.on(SOCKET_EVENTS.GAME_STATE_UPDATE, (s: GameState) => client.states.push(s));
  socket.on(SOCKET_EVENTS.HAND_RESULT, (r: HandResult) => client.results.push(r));
  socket.on(SOCKET_EVENTS.ERROR, (e: { message: string }) => client.errors.push(e.message));
  await until(() => socket.connected);
  return client;
}
async function join(id: string): Promise<Client> {
  const client = await open(id);
  client.socket.emit(SOCKET_EVENTS.JOIN_TABLE, { tableId: table });
  await until(() => client.states.length);
  return client;
}
async function startHeadsUp() {
  const a = await join("a");
  const b = await join("b");
  await until(() => last(a).phase === "preflop");
  return { a, b };
}
const current = (clients: Client[]) => clients.find((c) => c.id === last(c).players[last(c).currentPlayerIndex].id)!;

describe("connexion et diffusion", () => {
  it("refuse une connexion sans session", async () => {
    const socket = connect(url, { forceNew: true, reconnection: false });
    sockets.push(socket);
    const error = await new Promise<Error>((resolve) => socket.on("connect_error", resolve));
    expect(error.message).toBe("Unauthorized");
  });

  it("n'envoie jamais les cartes adverses ni les champs internes", async () => {
    const { a, b } = await startHeadsUp();
    for (const client of [a, b]) {
      expect(me(client).hand).toHaveLength(2);
      for (const state of client.states) {
        expect(state.players.filter((p) => p.id !== client.id).every((p) => p.hand.length === 0)).toBe(true);
        expect(state).not.toHaveProperty("deck");
        expect(state).not.toHaveProperty("committed");
      }
    }
  });

  it("refuse un message malformé sans perturber la partie", async () => {
    const { a, b } = await startHeadsUp();
    const player = current([a, b]);
    player.socket.emit(SOCKET_EVENTS.PLAYER_ACTION, null);
    player.socket.emit(SOCKET_EVENTS.PLAYER_ACTION, { type: "raise", amount: "abc" });
    player.socket.emit(SOCKET_EVENTS.JOIN_TABLE);
    await until(() => player.errors.length === 2);
    player.socket.emit(SOCKET_EVENTS.PLAYER_ACTION, { type: "call" });
    await until(() => last(a).players.every((p) => p.currentBet === 20));
  });
});

describe("partir et revenir", () => {
  it("rafraîchir la page garde la place, les cartes et les jetons (BUG-02)", async () => {
    const { a, b } = await startHeadsUp();
    const before = me(b);
    loseConnection(b);
    const back = await join("b");
    expect(me(back)).toEqual(before);
    await sleep(400); // le délai de grâce de la première connexion est annulé
    expect(seatOf(a, "b").status).toBe("active");
  });

  it("un joueur qui ne revient pas quitte la main après le délai", async () => {
    const { a, b } = await startHeadsUp();
    loseConnection(b);
    await sleep(100);
    expect(last(a).phase).toBe("preflop");
    await until(() => a.results.length);
    expect(a.results[0].winners[0].playerId).toBe("a");
    await until(() => last(a).phase === "waiting");
  });

  it("revenir après le délai rend son tapis, pas un tapis neuf", async () => {
    const { a, b } = await startHeadsUp();
    loseConnection(b);
    await until(() => last(a).phase === "waiting");
    const left = seatOf(a, "b").chips;
    expect(left).toBeLessThan(1000);

    const back = await join("b");
    await until(() => last(back).phase === "preflop");
    expect(last(back).players).toHaveLength(2);
    expect(me(back).hand).toHaveLength(2);
    expect(me(back).chips + me(back).currentBet).toBe(left);
  });

  it("fermer un onglet sur deux garde la place (BUG-11)", async () => {
    const { a, b } = await startHeadsUp();
    const secondTab = await join("b");
    secondTab.socket.emit(SOCKET_EVENTS.LEAVE_TABLE);
    secondTab.socket.disconnect();
    await sleep(400);
    expect(seatOf(a, "b").status).toBe("active");
    expect(b.socket.connected).toBe(true);
  });

  it("le bouton Leave fait quitter tout de suite", async () => {
    const { a, b } = await startHeadsUp();
    b.socket.emit(SOCKET_EVENTS.LEAVE_TABLE);
    await until(() => a.results.length, 200);
    expect(seatOf(a, "b").status).toBe("eliminated");
  });

  it("quitter en fermant aussitôt la connexion, comme le fait la page, libère la place", async () => {
    const { a, b } = await startHeadsUp();
    b.socket.emit(SOCKET_EVENTS.LEAVE_TABLE);
    b.socket.disconnect();
    await until(() => a.results.length, 200);
    expect(seatOf(a, "b").status).toBe("eliminated");
  });

  it("rafraîchir ne redonne pas 30 secondes de réflexion", async () => {
    const { a, b } = await startHeadsUp();
    const slow = current([a, b]);
    const other = slow === a ? b : a;
    const start = Date.now();
    await sleep(400);
    loseConnection(slow);
    await join(slow.id);
    await until(() => other.results.length);
    expect(Date.now() - start).toBeLessThan(950); // 700 ms au total, pas 400 + 700
  });

  it("changer de table libère la première", async () => {
    const { a, b } = await startHeadsUp();
    b.socket.emit(SOCKET_EVENTS.JOIN_TABLE, { tableId: `${table}-bis` });
    await until(() => seatOf(a, "b").status === "eliminated");
  });
});

describe("messages groupés par un client modifié", () => {
  it("rejoindre deux tables d'un coup ne laisse pas de joueur fantôme", async () => {
    const { a } = await startHeadsUp();
    const cheat = await open("fantome");
    cheat.socket.emit(SOCKET_EVENTS.JOIN_TABLE, { tableId: table });
    cheat.socket.emit(SOCKET_EVENTS.JOIN_TABLE, { tableId: `${table}-bis` });
    await until(() => cheat.states.some((s) => s.id === `${table}-bis`));
    await until(() => seatOf(a, "fantome")?.status === "eliminated");
  });

  it("rejoindre puis quitter d'un coup libère bien la place", async () => {
    const { a, b } = await startHeadsUp();
    b.socket.emit(SOCKET_EVENTS.JOIN_TABLE, { tableId: table });
    b.socket.emit(SOCKET_EVENTS.LEAVE_TABLE);
    await sleep(80);
    expect(seatOf(a, "b").status).toBe("eliminated");
  });

  it("un cookie mal formé est refusé proprement", async () => {
    const socket = connect(url, { extraHeaders: { cookie: "session=%" }, forceNew: true, reconnection: false });
    sockets.push(socket);
    const error = await new Promise<Error>((resolve) => socket.on("connect_error", resolve));
    expect(error.message).toBe("Unauthorized");
  });
});

describe("fin de partie", () => {
  /** Enchaîne les all-in jusqu'à ce qu'un des deux joueurs soit ruiné. */
  async function playUntilBust() {
    const { a, b } = await startHeadsUp();
    for (;;) {
      await until(() => last(a).phase === "preflop");
      for (let i = 0; i < 2 && last(a).phase === "preflop"; i++) {
        const seen = a.states.length;
        current([a, b]).socket.emit(SOCKET_EVENTS.PLAYER_ACTION, { type: "all-in" });
        await until(() => a.states.length > seen);
      }
      await until(() => last(a).phase === "showdown");
      const loser = [a, b].find((c) => seatOf(a, c.id).chips === 0);
      if (loser) return { loser, winner: loser === a ? b : a };
      await until(() => last(a).phase !== "showdown"); // pot partagé : main suivante
    }
  }

  it.each([["pendant le showdown", 0], ["après le showdown", 200]])(
    "le gagnant part %s : la table ferme et le spectateur est prévenu",
    async (_label, delay) => {
      const { loser, winner } = await playUntilBust();
      await sleep(delay);
      winner.socket.emit(SOCKET_EVENTS.LEAVE_TABLE);
      await until(() => loser.closed, 600);
      const reply = new Promise<TableSummary[]>((resolve) => loser.socket.once(SOCKET_EVENTS.TABLES_UPDATE, resolve));
      loser.socket.emit(SOCKET_EVENTS.PLAYER_ACTION, { type: "fold" });
      loser.socket.emit(SOCKET_EVENTS.LIST_TABLES);
      expect((await reply).some((t) => t.id === table)).toBe(false);
    }
  );

  it("un joueur all-in déconnecté garde ses chances jusqu'à la fin de la main", async () => {
    // Un spectateur de plus pour que la main continue : c entre à la 2e main.
    const { a, b } = await startHeadsUp();
    const c = await join("c");
    const all = [a, b, c];
    current(all).socket.emit(SOCKET_EVENTS.PLAYER_ACTION, { type: "fold" });
    await until(() => last(a).phase === "preflop" && me(c).hand.length === 2);

    const seen = a.states.length;
    const gone = current(all);
    gone.socket.emit(SOCKET_EVENTS.PLAYER_ACTION, { type: "all-in" });
    await until(() => a.states.length > seen);
    const watcher = all.find((x) => x !== gone)!;
    loseConnection(gone);
    await sleep(400); // plus que le délai de retour, moins que le timer de tour
    expect(last(watcher).phase).toBe("preflop");
    expect(seatOf(watcher, gone.id).status).toBe("all-in");
  });
});

describe("tables vides (BUG-19)", () => {
  async function listed(client: Client): Promise<boolean> {
    const reply = new Promise<TableSummary[]>((resolve) => client.socket.once(SOCKET_EVENTS.TABLES_UPDATE, resolve));
    client.socket.emit(SOCKET_EVENTS.LIST_TABLES);
    return (await reply).some((t) => t.id === table);
  }

  it("disparaît du Lobby quand tout le monde est parti", async () => {
    const { a, b } = await startHeadsUp();
    const visitor = await open("visiteur");
    expect(await listed(visitor)).toBe(true);
    a.socket.emit(SOCKET_EVENTS.LEAVE_TABLE);
    b.socket.emit(SOCKET_EVENTS.LEAVE_TABLE);
    await sleep(50);
    expect(await listed(visitor)).toBe(false);
    await sleep(800); // aucun timer restant ne doit la recréer
    expect(await listed(visitor)).toBe(false);
  });

  it("reste ouverte tant qu'un joueur peut encore revenir", async () => {
    const { a, b } = await startHeadsUp();
    const visitor = await open("visiteur");
    loseConnection(a);
    loseConnection(b);
    await sleep(80);
    expect(await listed(visitor)).toBe(true);
    await sleep(400);
    expect(await listed(visitor)).toBe(false);
  });
});
