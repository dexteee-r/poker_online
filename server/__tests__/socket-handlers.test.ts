// @vitest-environment node
import { createServer, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { Server } from "socket.io";
import { io as connect, type Socket } from "socket.io-client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { signToken, verifyToken } from "../../src/lib/auth/jwt";
import { SOCKET_EVENTS } from "../../src/lib/socket/events";
import type { GameOutcome, GameState, HandResult, MinigameResult, SeatNotice, TableSummary } from "../../src/lib/types/game";

// Durées raccourcies, lues par server/config.ts au chargement.
vi.hoisted(() => {
  process.env.NEXT_HAND_DELAY_MS = "100";
  process.env.SHOWDOWN_DELAY_MS = "100";
  process.env.TURN_TIME_LIMIT_MS = "700";
  process.env.RECONNECT_GRACE_MS = "250";
});
import { registerSocketHandlers, type GameLedger } from "../socket-handlers";
import { getTable } from "../table-manager";

type OpenGame = Awaited<ReturnType<GameLedger["openGame"]>>;
/** Faux registre : `broke` n'ont pas de quoi payer, `onOpen` simule une base lente ou en panne. */
const ledger = {
  broke: new Set<string>(),
  onOpen: async (): Promise<void> => {},
  settled: [] as GameOutcome[],
  cancelled: [] as string[],
  buyIns: [] as number[],
  async openGame(tableName: string, ids: string[], buyIn: number): Promise<OpenGame> {
    ledger.buyIns.push(buyIn);
    await ledger.onOpen();
    const paidIds = ids.filter((id) => !ledger.broke.has(id));
    return paidIds.length < 2 ? null : { gameId: `game-${tableName}`, paidIds };
  },
  async settleGame(outcome: GameOutcome) {
    ledger.settled.push(outcome);
  },
  async cancelGame(gameId: string) {
    ledger.cancelled.push(gameId);
  },
} satisfies GameLedger & Record<string, unknown>;

let http: HttpServer;
let io: Server;
let url: string;
let table: string;
let counter = 0;
let sockets: Socket[] = [];

beforeAll(async () => {
  http = createServer();
  io = new Server(http);
  registerSocketHandlers(io, ledger, verifyToken);
  await new Promise<void>((resolve) => http.listen(0, resolve));
  url = `http://localhost:${(http.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await io.close();
});
beforeEach(() => {
  table = `table-${counter++}`;
  ledger.broke.clear();
  ledger.onOpen = async () => {};
  ledger.settled = [];
  ledger.cancelled = [];
  ledger.buyIns = [];
});
afterEach(() => {
  sockets.forEach((s) => s.disconnect());
  sockets = [];
});

/** Parties de ce test enregistrées (les départs du test précédent peuvent arriver après coup). */
const settledHere = () => ledger.settled.filter((o) => o.gameId === `game-${table}`);

interface Client {
  id: string;
  socket: Socket;
  states: GameState[];
  results: HandResult[];
  errors: string[];
  over: GameOutcome[];
  rejected: string[];
}
const last = (c: Client) => c.states[c.states.length - 1];
const me = (c: Client) => last(c).players.find((p) => p.id === c.id)!;
const seatOf = (c: Client, id: string) => last(c).players.find((p) => p.id === id)!;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = (check: () => unknown, timeout = 2000) => vi.waitFor(() => expect(check()).toBeTruthy(), { timeout, interval: 10 });

/** Coupure subie (réseau, page rafraîchie), à la différence de `socket.disconnect()`. */
const loseConnection = (c: Client) => c.socket.io.engine.close();

async function dial(id: string): Promise<Socket> {
  const token = await signToken({ sub: id, name: id, email: `${id}@poker.test`, role: "player", pwd: "" });
  const socket = connect(url, { extraHeaders: { cookie: `session=${token}` }, forceNew: true, reconnection: false });
  sockets.push(socket);
  return socket;
}
async function open(id: string): Promise<Client> {
  const socket = await dial(id);
  const client: Client = { id, socket, states: [], results: [], errors: [], over: [], rejected: [] };
  socket.on(SOCKET_EVENTS.GAME_OVER, (o: GameOutcome) => client.over.push(o));
  socket.on(SOCKET_EVENTS.JOIN_REJECTED, (r: { reason: string }) => client.rejected.push(r.reason));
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
async function launch(...ids: string[]): Promise<Client[]> {
  const clients: Client[] = [];
  for (const id of ids) clients.push(await join(id));
  await until(() => last(clients[0]).players.length === ids.length);
  clients[0].socket.emit(SOCKET_EVENTS.START_GAME);
  await until(() => clients.every((c) => last(c).phase === "preflop"));
  return clients;
}
async function startHeadsUp() {
  const [a, b] = await launch("a", "b");
  return { a, b };
}
const current = (clients: Client[]) => clients.find((c) => c.id === last(c).players[last(c).currentPlayerIndex].id)!;

describe("connexion et diffusion", () => {
  it.each([["géant", "x".repeat(41)], ["avec un chemin", "../profile"], ["vide", ""], ["non textuel", { a: 1 }]])(
    "refuse un nom de table %s",
    async (_label, tableId) => {
      const a = await open("a");
      a.socket.emit(SOCKET_EVENTS.JOIN_TABLE, { tableId });
      await until(() => a.rejected.length);
      expect(a.rejected).toEqual(["invalid_name"]);
    }
  );

  it("limite un joueur à 10 connexions, sans gêner les autres", async () => {
    const tabs: Client[] = [];
    for (let i = 0; i < 10; i++) tabs.push(await open("glouton"));
    // L'événement, et non l'état : la coupure peut arriver avant qu'on ait vu la connexion.
    const extra = await dial("glouton");
    const reason = await new Promise((resolve) => extra.on("disconnect", resolve));
    expect(reason).toBe("io server disconnect");
    expect(tabs.every((t) => t.socket.connected)).toBe(true);
    expect((await open("autre")).socket.connected).toBe(true);
  });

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

  it("montre les mains à l'abattage, pas celle d'un joueur couché", async () => {
    const clients = await launch("a", "b", "c");
    const [a] = clients;
    const folder = current(clients);
    for (const type of ["fold", "all-in", "all-in"]) {
      const player = current(clients);
      player.socket.emit(SOCKET_EVENTS.PLAYER_ACTION, { type });
      await until(() => a.results.length || current(clients) !== player);
    }
    await until(() => a.results.length);
    const shown = a.results[0].revealedHands;
    expect(shown.map((r) => r.playerId).sort()).toEqual(["a", "b", "c"].filter((id) => id !== folder.id));
    expect(shown.every((r) => r.cards.length === 2 && r.hand.bestCards.length === 5)).toBe(true);
  });

  it("refuse un message malformé sans perturber la partie", async () => {
    const { a, b } = await startHeadsUp();
    const player = current([a, b]);
    player.socket.emit(SOCKET_EVENTS.PLAYER_ACTION, null);
    player.socket.emit(SOCKET_EVENTS.PLAYER_ACTION, { type: "raise", amount: "abc" });
    player.socket.emit(SOCKET_EVENTS.JOIN_TABLE);
    await until(() => player.errors.length === 2);
    expect(player.errors).toEqual(["Action invalide.", expect.any(String)]);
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
    await until(() => a.over.length);
    expect(a.over[0].winnerId).toBe("a");
    expect(settledHere()).toHaveLength(1);
  });

  it("revenir après le délai rend son tapis, pas un tapis neuf", async () => {
    const [a, b, c] = await launch("a", "b", "c");
    const gone = [a, b, c].find((x) => me(x).currentBet === 20)!; // grosse blind
    const watcher = [a, b, c].find((x) => x !== gone)!;
    loseConnection(gone);
    await until(() => seatOf(watcher, gone.id).status === "eliminated");

    const back = await join(gone.id);
    expect(me(back)).toMatchObject({ status: "waiting", chips: 980, hand: [] });
    expect(last(back).players).toHaveLength(3);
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

  it("envoie le temps restant, sans le remettre à zéro pour qui revient", async () => {
    const { a, b } = await startHeadsUp();
    const slow = current([a, b]);
    expect(last(slow).turn?.limitMs).toBe(700);
    expect(last(slow).turn!.endsInMs).toBeGreaterThan(600);
    await sleep(300);
    const back = await join(slow.id);
    expect(last(back).turn!.endsInMs).toBeLessThan(450);
    await until(() => last(a).phase === "showdown");
    expect(last(a).turn).toBeNull();
  });

  it("changer de table libère la première", async () => {
    const { a, b } = await startHeadsUp();
    b.socket.emit(SOCKET_EVENTS.JOIN_TABLE, { tableId: `${table}-bis` });
    await until(() => seatOf(a, "b").status === "eliminated");
  });
});

describe("messages groupés par un client modifié", () => {
  it("rejoindre deux tables d'un coup ne laisse pas de joueur fantôme", async () => {
    const a = await join("a"); // salle d'attente
    const cheat = await open("fantome");
    cheat.socket.emit(SOCKET_EVENTS.JOIN_TABLE, { tableId: table });
    cheat.socket.emit(SOCKET_EVENTS.JOIN_TABLE, { tableId: `${table}-bis` });
    await until(() => cheat.states.some((s) => s.id === `${table}-bis`));
    await sleep(50);
    expect(last(a).players.map((p) => p.id)).toEqual(["a"]);
  });

  it("rejoindre puis quitter d'un coup libère bien la place", async () => {
    const { a, b } = await startHeadsUp();
    b.socket.emit(SOCKET_EVENTS.JOIN_TABLE, { tableId: table });
    b.socket.emit(SOCKET_EVENTS.LEAVE_TABLE);
    await sleep(60);
    expect(seatOf(a, "b").status).toBe("eliminated");
  });

  it("un cookie mal formé est refusé proprement", async () => {
    const socket = connect(url, { extraHeaders: { cookie: "session=%" }, forceNew: true, reconnection: false });
    sockets.push(socket);
    const error = await new Promise<Error>((resolve) => socket.on("connect_error", resolve));
    expect(error.message).toBe("Unauthorized");
  });
});

describe("salle d'attente", () => {
  const SETTINGS = { smallBlind: 25, bigBlind: 50, maxPlayers: 4, buyIn: 2000, turnSeconds: 45 };

  it("applique les réglages du créateur et prélève sa mise", async () => {
    const a = await open("a");
    a.socket.emit(SOCKET_EVENTS.JOIN_TABLE, { tableId: table, settings: SETTINGS });
    await until(() => a.states.length);
    const b = await join("b");
    expect(last(b).settings).toEqual(SETTINGS);
    a.socket.emit(SOCKET_EVENTS.START_GAME);
    await until(() => last(a).phase === "preflop");
    expect(ledger.buyIns).toEqual([2000]);
    expect(last(a)).toMatchObject({ smallBlind: 25, bigBlind: 50 });
    // Le délai de jeu vient des tests (700 ms) : il remplace celui de la table.
    expect(last(a).turn?.limitMs).toBe(700);
  });

  it.each([
    ["inconnus", { ...SETTINGS, smallBlind: 7 }],
    ["mise trop petite pour les blinds", { ...SETTINGS, smallBlind: 100, bigBlind: 200, buyIn: 500 }],
    ["pas un objet", "6 joueurs"],
  ])("réglages invalides (%s) : ceux par défaut", async (_label, settings) => {
    const a = await open("a");
    a.socket.emit(SOCKET_EVENTS.JOIN_TABLE, { tableId: table, settings });
    await until(() => a.states.length);
    expect(last(a).settings).toEqual({ smallBlind: 10, bigBlind: 20, maxPlayers: 6, buyIn: 1000, turnSeconds: 30 });
  });

  it("n'envoie l'hôte et le lancement qu'au bon moment", async () => {
    const a = await join("a");
    const b = await join("b");
    await until(() => last(a).players.length === 2);
    expect(last(b)).toMatchObject({ stage: "lobby", hostId: "a" });
    b.socket.emit(SOCKET_EVENTS.START_GAME);
    await until(() => b.errors.length);
    expect(last(a).stage).toBe("lobby");
  });

  it("refuse un retardataire", async () => {
    await startHeadsUp();
    const late = await open("tard");
    late.socket.emit(SOCKET_EVENTS.JOIN_TABLE, { tableId: table });
    await until(() => late.rejected.length);
    expect(late.rejected).toEqual(["in_progress"]);
    expect(late.states).toHaveLength(0);
  });

  it("refuse un 7e joueur", async () => {
    for (const id of ["a", "b", "c", "d", "e", "f"]) await join(id);
    const seventh = await open("g");
    seventh.socket.emit(SOCKET_EVENTS.JOIN_TABLE, { tableId: table });
    await until(() => seventh.rejected.length);
    expect(seventh.rejected).toEqual(["table_full"]);
  });

  it("écarte un joueur au solde insuffisant et joue sans lui", async () => {
    ledger.broke.add("pauvre");
    const a = await join("a");
    const poor = await join("pauvre");
    await join("b");
    await until(() => last(a).players.length === 3);
    a.socket.emit(SOCKET_EVENTS.START_GAME);
    await until(() => poor.rejected.length && last(a).phase === "preflop");
    expect(poor.rejected).toEqual(["insufficient_chips"]);
    expect(last(a).players.map((p) => p.id)).toEqual(["a", "b"]);
  });

  it("une panne de la base rouvre la salle d'attente", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    ledger.onOpen = async () => { throw new Error("base en panne"); };
    const a = await join("a");
    await join("b");
    await until(() => last(a).players.length === 2);
    a.socket.emit(SOCKET_EVENTS.START_GAME);
    await until(() => a.errors.length);
    expect(last(a).stage).toBe("lobby");
    vi.restoreAllMocks();
  });

  it("rembourse si tout le monde part pendant le prélèvement", async () => {
    ledger.onOpen = () => sleep(150) as Promise<void>;
    const a = await join("a");
    const b = await join("b");
    await until(() => last(a).players.length === 2);
    a.socket.emit(SOCKET_EVENTS.START_GAME);
    await sleep(40);
    a.socket.disconnect();
    b.socket.disconnect();
    await until(() => ledger.cancelled.length);
    expect(settledHere()).toHaveLength(0);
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

  it.each([["pendant le showdown", 0], ["après l'écran de fin", 200]])(
    "le gagnant part %s : la partie est enregistrée et le perdant voit le bilan",
    async (_label, delay) => {
      const { loser, winner } = await playUntilBust();
      await sleep(delay);
      winner.socket.emit(SOCKET_EVENTS.LEAVE_TABLE);
      await until(() => loser.over.length, 600);
      expect(loser.over[0].winnerId).toBe(winner.id);
      expect(loser.over[0].results.find((r) => r.playerId === loser.id)).toMatchObject({ result: "loss", finalChips: 0 });
      await sleep(150);
      expect(settledHere()).toHaveLength(1);
      const reply = new Promise<TableSummary[]>((resolve) => loser.socket.once(SOCKET_EVENTS.TABLES_UPDATE, resolve));
      loser.socket.emit(SOCKET_EVENTS.PLAYER_ACTION, { type: "fold" });
      loser.socket.emit(SOCKET_EVENTS.LIST_TABLES);
      expect((await reply).some((t) => t.id === table)).toBe(false);
    }
  );

  it("un joueur all-in déconnecté garde ses chances jusqu'à la fin de la main", async () => {
    const all = await launch("a", "b", "c");
    const [a] = all;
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

describe("mini-jeu et rachat (GAME-3)", () => {
  /** Partie à trois, puis `c` ruiné à la main (sans jouer de main : le test porte sur le rachat). */
  async function threeWithRuined() {
    const all = await launch("a", "b", "c");
    const state = getTable(table)!;
    const i = state.players.findIndex((p) => p.id === "c");
    state.players[i] = { ...state.players[i], chips: 0, status: "eliminated", hand: [], currentBet: 0 };
    const [a, , c] = all;
    const results: MinigameResult[] = [];
    c.socket.on(SOCKET_EVENTS.MINIGAME_RESULT, (r: MinigameResult) => results.push(r));
    c.socket.emit(SOCKET_EVENTS.JOIN_TABLE, { tableId: table }); // renvoie l'état à jour
    await until(() => last(c).rebuy);
    return { a, c, results };
  }

  it("le joueur ruiné reçoit l'offre, pas les autres", async () => {
    const { a, c } = await threeWithRuined();
    expect(last(c).rebuy).toEqual({ cap: 500, minimum: 20 });
    expect(last(a).rebuy).toBeNull();
  });

  it("un score impossible vu la durée de la course est ramené au possible", async () => {
    const { c, results } = await threeWithRuined();
    c.socket.emit(SOCKET_EVENTS.MINIGAME_SCORE, { score: 900 }); // sans début de course : ignoré
    c.socket.emit(SOCKET_EVENTS.MINIGAME_START);
    await sleep(200);
    c.socket.emit(SOCKET_EVENTS.MINIGAME_SCORE, { score: 900 });
    c.socket.emit(SOCKET_EVENTS.MINIGAME_SCORE, { score: 900 }); // une course ne compte qu'une fois
    await until(() => results.length);
    await sleep(100);
    expect(results).toHaveLength(1);
    expect(results[0].score).toBeLessThanOrEqual(10); // 0,2 s à 25 points par seconde au plus
    c.socket.emit(SOCKET_EVENTS.MINIGAME_REBUY);
    await until(() => c.errors.length);
    expect(c.errors.at(-1)).toMatch(/au moins 20 jetons/);
  });

  it("une vraie course rachète le joueur, qui rejoue à la main suivante", async () => {
    const { a, c, results } = await threeWithRuined();
    c.socket.emit(SOCKET_EVENTS.MINIGAME_START);
    await sleep(2200); // 2,2 s de course : jusqu'25 x 2,2 = 55 points possibles
    c.socket.emit(SOCKET_EVENTS.MINIGAME_SCORE, { score: 50 });
    await until(() => results.length);
    expect(results[0]).toEqual({ score: 50, best: 50, chips: 25 });

    c.socket.emit(SOCKET_EVENTS.MINIGAME_REBUY);
    await until(() => seatOf(a, "c").chips === 25);
    expect(seatOf(a, "c").status).toBe("waiting");
    expect(last(c).rebuy).toBeNull(); // un seul rachat
    c.socket.emit(SOCKET_EVENTS.MINIGAME_REBUY);
    await until(() => c.errors.length);
  });

  it("un joueur qui a encore des jetons ne peut pas se racheter", async () => {
    const [a] = await launch("a", "b", "c");
    a.socket.emit(SOCKET_EVENTS.MINIGAME_START);
    a.socket.emit(SOCKET_EVENTS.MINIGAME_REBUY);
    await until(() => a.errors.length);
    expect(a.errors[0]).toMatch(/Rachat impossible/);
  });
});

describe("Lobby en direct et annonces à la table (LOBBY-1, WS-4)", () => {
  /** Page Lobby ouverte : demande la liste une fois, puis garde tout ce qui arrive. */
  async function openLobby(id: string) {
    const client = await open(id);
    const lists: TableSummary[][] = [];
    client.socket.on(SOCKET_EVENTS.TABLES_UPDATE, (list: TableSummary[]) => lists.push(list));
    client.socket.emit(SOCKET_EVENTS.LIST_TABLES);
    await until(() => lists.length);
    const latest = () => lists[lists.length - 1].find((t) => t.id === table);
    return { client, lists, latest };
  }

  it("la liste se met à jour toute seule : arrivée, lancement, table fermée", async () => {
    const lobby = await openLobby("visiteur");
    expect(lobby.latest()).toBeUndefined();

    const a = await join("a");
    await until(() => lobby.latest()?.playerCount === 1);
    await join("b");
    await until(() => lobby.latest()?.playerCount === 2);
    a.socket.emit(SOCKET_EVENTS.START_GAME);
    await until(() => lobby.latest()?.stage === "playing");

    // À deux, un départ termine la partie et ferme la table. Pause d'abord : aucun envoi déjà
    // en attente ne doit pouvoir la faire disparaître à la place de la fermeture.
    await sleep(400);
    const asked = lobby.lists.length;
    a.socket.emit(SOCKET_EVENTS.LEAVE_TABLE);
    await until(() => lobby.lists.length > asked && !lobby.latest());
  });

  it("une salle d'attente vidée disparaît aussitôt de la liste", async () => {
    const lobby = await openLobby("visiteur");
    const a = await join("a");
    await until(() => lobby.latest()?.playerCount === 1);
    await sleep(400); // plus aucun envoi en attente : seule la fermeture peut prévenir le Lobby
    a.socket.emit(SOCKET_EVENTS.LEAVE_TABLE);
    await until(() => !lobby.latest(), 1000);
  });

  it("un joueur assis ne reçoit plus la liste du Lobby", async () => {
    const lobby = await openLobby("a");
    lobby.client.socket.emit(SOCKET_EVENTS.JOIN_TABLE, { tableId: table });
    await until(() => lobby.client.states.length);
    const seen = lobby.lists.length;
    await join("b");
    await sleep(400);
    expect(lobby.lists.length).toBe(seen);
  });

  it("annonce les arrivées et départs avec le nom, pas un retour après une coupure", async () => {
    const a = await join("a");
    const joined: SeatNotice[] = [];
    const left: SeatNotice[] = [];
    a.socket.on(SOCKET_EVENTS.PLAYER_JOINED, (n: SeatNotice) => joined.push(n));
    a.socket.on(SOCKET_EVENTS.PLAYER_LEFT, (n: SeatNotice) => left.push(n));

    const b = await join("b");
    await until(() => joined.length);
    expect(joined).toEqual([{ playerId: "b", name: "b" }]);

    loseConnection(b); // page rafraîchie : b revient tout de suite
    await join("b");
    await sleep(100);
    expect(joined).toHaveLength(1);

    const c = await join("c");
    await until(() => joined.length === 2);
    c.socket.emit(SOCKET_EVENTS.LEAVE_TABLE);
    await until(() => left.length);
    expect(left).toEqual([{ playerId: "c", name: "c" }]);
  });
});
