import { beforeEach, describe, expect, it } from "vitest";
import type { PlayerAction, ServerGameState } from "../../src/lib/types/game";
import { getBetToMatch } from "../../src/lib/poker/bets";
import {
  applyPlayerAction,
  beginStart,
  concludeGame,
  getOrCreateTable,
  getTable,
  joinTable,
  launchGame,
  listTables,
  removePlayer,
  reopenLobby,
  startNextHand,
  validatePlayerAction,
} from "../table-manager";

let counter = 0;
let table = "";
beforeEach(() => {
  table = `test-${counter++}`;
});

const sit = (...ids: string[]) => ids.forEach((id) => joinTable(table, id, id));
/** Assoit les joueurs et lance la partie (tous ont payé). */
const play = (...ids: string[]) => {
  sit(...ids);
  beginStart(table, ids[0]);
  launchGame(table, "game", ids);
};
const current = () => getOrCreateTable(table);
const toAct = () => current().players[current().currentPlayerIndex].id;
const totalChips = (s: ServerGameState) => s.pot + s.players.reduce((sum, p) => sum + p.chips + p.currentBet, 0);

/** Joue des all-in jusqu'à ce qu'un joueur soit ruiné (un partage relance une main). */
function playUntilBust() {
  for (let i = 0; i < 100; i++) {
    while (current().phase !== "showdown") applyPlayerAction(table, toAct(), { type: "all-in" });
    if (current().players.some((p) => p.chips === 0)) return;
    startNextHand(table);
  }
  throw new Error("personne n'a été ruiné");
}

const HIGH_STAKES = { smallBlind: 50, bigBlind: 100, maxPlayers: 3, buyIn: 5000, turnSeconds: 15 };

describe("réglages d'une table", () => {
  it("prend ceux du créateur, et ignore ceux des suivants", () => {
    joinTable(table, "a", "a", HIGH_STAKES);
    joinTable(table, "b", "b", { ...HIGH_STAKES, buyIn: 500, smallBlind: 5, bigBlind: 10 });
    expect(current().settings).toEqual(HIGH_STAKES);
    expect(current().players.map((p) => p.chips)).toEqual([5000, 5000]);
    expect(beginStart(table, "a")).toEqual({ playerIds: ["a", "b"], buyIn: 5000 });
    launchGame(table, "game", ["a", "b"]);
    expect(current()).toMatchObject({ smallBlind: 50, bigBlind: 100 });
    expect(current().players.map((p) => p.currentBet).sort((x, y) => x - y)).toEqual([50, 100]);
    expect(listTables("a")[0]).toMatchObject({ id: table, settings: HIGH_STAKES });
  });

  it("limite les places au nombre choisi", () => {
    joinTable(table, "a", "a", HIGH_STAKES);
    sit("b", "c");
    expect(joinTable(table, "d", "d")).toBe("table_full");
  });

  it("le bilan rend la mise de la table", () => {
    joinTable(table, "a", "a", HIGH_STAKES);
    sit("b");
    beginStart(table, "a");
    launchGame(table, "game", ["a", "b"]);
    removePlayer(table, "b");
    startNextHand(table); // la main en cours se termine d'abord
    expect(concludeGame(table)).toMatchObject({ buyIn: 5000, winnerId: "a" });
  });
});

describe("table-manager", () => {
  it("attend que le créateur lance la partie", () => {
    sit("a");
    expect(beginStart(table, "a")).toHaveProperty("error"); // seul
    sit("b", "c");
    expect(current()).toMatchObject({ stage: "lobby", phase: "waiting" });
    expect(beginStart(table, "b")).toHaveProperty("error"); // pas le créateur
    expect(beginStart(table, "a")).toEqual({ playerIds: ["a", "b", "c"], buyIn: 1000 });
    expect(beginStart(table, "a")).toHaveProperty("error"); // double clic
    launchGame(table, "game", ["a", "b", "c"]);
    expect(current()).toMatchObject({ stage: "playing", phase: "preflop" });
    expect(current().players.every((p) => p.hand.length === 2)).toBe(true);
  });

  it("refuse les retardataires, pas un joueur qui revient", () => {
    play("a", "b", "c");
    expect(joinTable(table, "tard", "tard")).toBe("in_progress");
    removePlayer(table, "c");
    expect(joinTable(table, "c", "c")).toHaveProperty("players");
    expect(current().players).toHaveLength(3);
  });

  it("6 places, et un départ en salle d'attente en libère une", () => {
    sit("a", "b", "c", "d", "e", "f");
    expect(joinTable(table, "g", "g")).toBe("table_full");
    expect(joinTable(table, "a", "a")).toHaveProperty("players"); // déjà assis : il revient
    removePlayer(table, "b");
    expect(joinTable(table, "g", "g")).toHaveProperty("players");
    expect(current().players).toHaveLength(6);
  });

  it("le créateur qui quitte la salle d'attente passe la main au suivant", () => {
    sit("a", "b", "c");
    removePlayer(table, "a");
    expect(current().players.map((p) => [p.id, p.seatIndex])).toEqual([["b", 0], ["c", 1]]);
    expect(beginStart(table, "b")).toEqual({ playerIds: ["b", "c"], buyIn: 1000 });
  });

  it("ceux qui n'ont pas pu payer ne jouent pas", () => {
    sit("pauvre", "a", "b");
    beginStart(table, "pauvre");
    launchGame(table, "game", ["a", "b"]);
    expect(current().players.map((p) => [p.id, p.seatIndex])).toEqual([["a", 0], ["b", 1]]);
  });

  it("un lancement raté rouvre la salle d'attente", () => {
    sit("a", "b", "c");
    beginStart(table, "a");
    removePlayer(table, "b");
    expect(reopenLobby(table)?.players.map((p) => p.id)).toEqual(["a", "c"]);
    expect(current().stage).toBe("lobby");
  });

  it("la partie finit quand un seul joueur a des jetons", () => {
    play("a", "b");
    expect(concludeGame(table)).toBeNull(); // pas encore finie
    playUntilBust();
    expect(concludeGame(table)).toBeNull(); // on laisse voir le showdown
    startNextHand(table);
    const outcome = concludeGame(table)!;
    const winner = outcome.results.find((r) => r.result === "win")!;
    expect(winner).toMatchObject({ playerId: outcome.winnerId, finalChips: 2000 });
    expect(outcome.results.filter((r) => r.result === "loss")).toHaveLength(1);
    expect(getTable(table)).toBeUndefined();
  });

  it("partir à deux donne la victoire à l'autre, chacun garde ses jetons", () => {
    play("a", "b");
    const leaver = toAct();
    removePlayer(table, leaver);
    startNextHand(table);
    const outcome = concludeGame(table)!;
    expect(outcome.winnerId).not.toBe(leaver);
    expect(outcome.results.find((r) => r.playerId === leaver)).toMatchObject({ result: "loss", finalChips: 990 });
    expect(outcome.results.reduce((sum, r) => sum + r.finalChips, 0)).toBe(2000);
  });

  it("l'historique raconte la main, et repart à zéro à la suivante", () => {
    play("a", "b", "c");
    const [dealer, small, big] = [toAct(), ...["a", "b", "c"].filter((id) => id !== toAct())];
    applyPlayerAction(table, dealer, { type: "raise", amount: 60 });
    const second = toAct();
    applyPlayerAction(table, second, { type: "call" });
    removePlayer(table, toAct());
    const flop = current().communityCards;
    applyPlayerAction(table, toAct(), { type: "all-in" });
    applyPlayerAction(table, toAct(), { type: "fold" });

    const events = current().history;
    expect(events.map((e) => e.type)).toEqual(
      ["blind", "blind", "raise", "call", "leave", "street", "raise", "fold", "win"]
    );
    expect(events[2]).toEqual({ type: "raise", playerId: dealer, amount: 60, allIn: false });
    expect(events[3]).toEqual({ type: "call", playerId: second, amount: 50, allIn: false });
    expect([small, big]).toContain((events[4] as { playerId: string }).playerId);
    expect(events[5]).toEqual({ type: "street", phase: "flop", cards: flop });
    expect(events[6]).toMatchObject({ amount: 940, allIn: true });

    startNextHand(table);
    expect(current().history.map((e) => e.type)).toEqual(["blind", "blind"]);
  });

  it("le dernier en lice gagne même s'il part avant l'écran de fin", () => {
    play("a", "b");
    const leaver = toAct();
    const last = leaver === "a" ? "b" : "a";
    removePlayer(table, leaver);
    removePlayer(table, last);
    expect(concludeGame(table)?.winnerId).toBe(last);
  });

  it("ne relance pas une main déjà en cours (BUG-07)", () => {
    play("a", "b", "c");
    applyPlayerAction(table, toAct(), { type: "fold" });
    applyPlayerAction(table, toAct(), { type: "fold" });
    expect(startNextHand(table)).not.toBeNull();
    const before = current();
    expect(startNextHand(table)).toBeNull();
    expect(current()).toBe(before);
  });

  it("un départ face à un all-in règle la main sans planter", () => {
    play("a", "b", "c");
    applyPlayerAction(table, toAct(), { type: "all-in" });
    applyPlayerAction(table, toAct(), { type: "call" });
    const result = removePlayer(table, toAct());
    expect(result?.state.phase).toBe("showdown");
    expect(result?.handResult?.winners.length).toBeGreaterThan(0);
    expect(totalChips(current())).toBe(3000);
  });

  it("les blinds quittent la table : leurs mises restent à suivre et vont au gagnant", () => {
    play("a", "b", "c", "d");
    const before = totalChips(current());
    const blinds = current().players.filter((p) => p.currentBet > 0).map((p) => p.id);
    expect(blinds).toHaveLength(2);
    blinds.forEach((id) => removePlayer(table, id));

    expect(validatePlayerAction(table, toAct(), { type: "check" }).valid).toBe(false);
    applyPlayerAction(table, toAct(), { type: "call" });
    applyPlayerAction(table, toAct(), { type: "call" });
    while (current().phase !== "showdown") applyPlayerAction(table, toAct(), { type: "check" });
    expect(totalChips(current())).toBe(before);
  });

  it("une action sur une table fermée est refusée sans la recréer", () => {
    expect(validatePlayerAction(table, "a", { type: "fold" }).valid).toBe(false);
    expect(listTables("a").some((t) => t.id === table)).toBe(false);
  });

  it("parties aléatoires avec des départs et des retours : aucun jeton créé ou perdu", () => {
    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    let departures = 0;
    let finished = 0;
    for (let game = 0; game < 150; game++) {
      table = `leavers-${game}`;
      const ids = ["p0", "p1", "p2", "p3", "p4"];
      play(...ids);
      for (let step = 0; step < 300; step++) {
        const state = current();
        if (random() < 0.06) {
          removePlayer(table, ids[Math.floor(random() * ids.length)]);
          departures++;
        } else if (state.phase === "waiting") {
          const outcome = concludeGame(table)!;
          expect(outcome.results.reduce((sum, r) => sum + r.finalChips, 0)).toBe(5000);
          expect(outcome.results.filter((r) => r.result === "win")).toHaveLength(1);
          finished++;
          break;
        } else if (random() < 0.06) {
          sit(ids[Math.floor(random() * ids.length)]);
        } else if (state.phase === "showdown") {
          startNextHand(table);
        } else {
          const player = state.players[state.currentPlayerIndex];
          const passive: PlayerAction = { type: getBetToMatch(state) === player.currentBet ? "check" : "call" };
          const roll = random();
          let action = passive;
          if (roll < 0.08) action = { type: "all-in" };
          else if (roll < 0.3) action = { type: "raise", amount: state.minimumRaise };
          if (!validatePlayerAction(table, player.id, action).valid) action = passive;
          applyPlayerAction(table, player.id, action);
        }
        expect(totalChips(current())).toBe(5000);
      }
    }
    expect(departures).toBeGreaterThan(150);
    expect(finished).toBeGreaterThan(100);
  });

  it.each([2, 3, 6])("parties aléatoires à %i joueurs : aucun plantage, aucun jeton créé ou perdu", (count) => {
    let seed = 42 + count;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    let hands = 0;

    for (let game = 0; game < 40; game++) {
      table = `random-${count}-${game}`;
      play(...Array.from({ length: count }, (_, i) => `p${i}`));

      for (let h = 0; h < 60 && current().phase !== "waiting"; h++) {
        for (let step = 0; current().phase !== "showdown"; step++) {
          if (step > 500) throw new Error("main sans fin");
          const state = current();
          const player = state.players[state.currentPlayerIndex];
          const canCheck = getBetToMatch(state) === player.currentBet;
          const roll = random();
          const passive: PlayerAction = { type: canCheck ? "check" : "call" };
          let action = passive;
          if (roll < 0.1) action = { type: "all-in" };
          else if (roll < 0.25) action = { type: "fold" };
          else if (roll < 0.45) action = { type: "raise", amount: state.minimumRaise };
          if (!validatePlayerAction(table, player.id, action).valid) action = passive;
          applyPlayerAction(table, player.id, action);
        }
        hands++;
        expect(totalChips(current())).toBe(count * 1000);
        expect(current().players.every((p) => p.chips >= 0 && Number.isInteger(p.chips))).toBe(true);
        startNextHand(table);
      }
    }
    expect(hands).toBeGreaterThan(40);
  });
});
