import { beforeEach, describe, expect, it } from "vitest";
import type { PlayerAction, ServerGameState } from "../../src/lib/types/game";
import { getHighestBet } from "../../src/lib/poker/game-state";
import {
  addPlayerToTable,
  applyPlayerAction,
  getOrCreateTable,
  removePlayer,
  startNextHand,
  validatePlayerAction,
} from "../table-manager";

let counter = 0;
let table = "";
beforeEach(() => {
  table = `test-${counter++}`;
});

const join = (...ids: string[]) => ids.forEach((id) => addPlayerToTable(table, id, id));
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

describe("table-manager", () => {
  it("démarre la première main à 2 joueurs", () => {
    join("a");
    expect(current().phase).toBe("waiting");
    join("b");
    expect(current().phase).toBe("preflop");
  });

  it("un joueur arrivé en cours de main attend la suivante", () => {
    join("a", "b", "c");
    expect(current().players[2]).toMatchObject({ status: "waiting", hand: [] });
    applyPlayerAction(table, toAct(), { type: "fold" });
    startNextHand(table);
    expect(current().players[2].hand).toHaveLength(2);
  });

  it("repasse en attente quand il ne reste qu'un joueur avec des jetons", () => {
    join("a", "b");
    playUntilBust();
    const next = startNextHand(table);
    expect(next?.state.phase).toBe("waiting");
    expect(next?.state.communityCards).toHaveLength(0);
    expect(totalChips(current())).toBe(2000);
  });

  it("repart quand un nouveau joueur rejoint une table en attente (BUG-03)", () => {
    join("a", "b");
    const loser = toAct();
    removePlayer(table, loser);
    startNextHand(table);
    expect(current().phase).toBe("waiting");

    join("c");
    expect(current().phase).toBe("preflop");
    const leaver = current().players.find((p) => p.id === loser)!;
    expect(leaver).toMatchObject({ hand: [], currentBet: 0 });
    expect(current().players.filter((p) => p.currentBet > 0)).toHaveLength(2);
  });

  it("ne relance pas une main déjà en cours (BUG-07)", () => {
    join("a", "b", "c");
    applyPlayerAction(table, toAct(), { type: "fold" });
    expect(startNextHand(table)).not.toBeNull();
    const before = current();
    expect(startNextHand(table)).toBeNull();
    expect(current()).toBe(before);
  });

  it("un départ face à un all-in règle la main sans planter", () => {
    join("a", "b", "c");
    applyPlayerAction(table, toAct(), { type: "fold" });
    startNextHand(table);
    applyPlayerAction(table, toAct(), { type: "all-in" });
    applyPlayerAction(table, toAct(), { type: "call" });
    const result = removePlayer(table, toAct());
    expect(result?.state.phase).toBe("showdown");
    expect(result?.handResult?.winners.length).toBeGreaterThan(0);
    expect(totalChips(current())).toBe(3000);
  });

  it.each([2, 3, 6])("parties aléatoires à %i joueurs : aucun plantage, aucun jeton créé ou perdu", (count) => {
    let seed = 42 + count;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    let hands = 0;

    for (let game = 0; game < 40; game++) {
      table = `random-${count}-${game}`;
      join(...Array.from({ length: count }, (_, i) => `p${i}`));

      for (let h = 0; h < 60 && current().phase !== "waiting"; h++) {
        for (let step = 0; current().phase !== "showdown"; step++) {
          if (step > 500) throw new Error("main sans fin");
          const state = current();
          const player = state.players[state.currentPlayerIndex];
          const canCheck = getHighestBet(state.players) === player.currentBet;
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
