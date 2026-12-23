import { beforeEach, describe, expect, it } from "vitest";
import {
  applyPlayerAction,
  beginStart,
  concludeGame,
  getOrCreateTable,
  joinTable,
  launchGame,
  rebuyOffer,
  rebuyPlayer,
  startNextHand,
} from "../table-manager";

let counter = 0;
let table = "";
beforeEach(() => {
  table = `rebuy-${counter++}`;
});

const current = () => getOrCreateTable(table);
const seat = (id: string) => current().players.find((p) => p.id === id)!;
const toAct = () => current().players[current().currentPlayerIndex].id;

function play(...ids: string[]) {
  ids.forEach((id) => joinTable(table, id, id));
  beginStart(table, ids[0]);
  launchGame(table, "game", ids);
}

/**
 * À trois : le premier à parler fait tapis, le suivant suit, le dernier se couche, jusqu'à ce
 * qu'exactement un joueur soit ruiné (la partie continue à deux).
 * Rarement (environ 1 fois sur 600), deux joueurs tombent dans la même main : un petit tapis forcé
 * par la blind perd en même temps. Le test veut un seul ruiné : on recommence alors sur une table neuve.
 */
function bustOneOfThree(): string {
  for (let i = 0; i < 200; i++) {
    let actions = 0;
    while (current().phase !== "showdown") {
      const action = actions === 0 ? "all-in" : actions === 1 ? "call" : "fold";
      applyPlayerAction(table, toAct(), { type: action });
      actions++;
    }
    const ruined = current().players.filter((p) => p.chips === 0);
    if (ruined.length === 1) return ruined[0].id;
    if (ruined.length > 1) {
      table = `rebuy-${counter++}`;
      play("a", "b", "c");
      continue;
    }
    startNextHand(table); // pot partagé : on recommence
  }
  throw new Error("personne n'a été ruiné");
}

describe("rachat par le mini-jeu (GAME-3)", () => {
  it("seul un joueur ruiné, en pleine partie, a droit au rachat", () => {
    ["a", "b", "c"].forEach((id) => joinTable(table, id, id));
    expect(rebuyOffer(current(), "a")).toBeNull(); // salle d'attente
    beginStart(table, "a");
    launchGame(table, "game", ["a", "b", "c"]);
    const ruined = bustOneOfThree();
    const others = ["a", "b", "c"].filter((id) => id !== ruined);

    expect(rebuyOffer(current(), ruined)).toEqual({ cap: 500, minimum: 20 });
    for (const id of others) expect(rebuyOffer(current(), id)).toBeNull(); // à l'abattage aussi
    startNextHand(table); // et toujours après, quand il est devenu spectateur
    expect(seat(ruined).status).toBe("eliminated");
    expect(rebuyOffer(current(), ruined)).toEqual({ cap: 500, minimum: 20 });
    for (const id of others) expect(rebuyOffer(current(), id)).toBeNull();
    expect(rebuyPlayer(table, others[0], 400)).toHaveProperty("error");
  });

  it("le joueur racheté revient à la main suivante, plafonné, une seule fois", () => {
    play("a", "b", "c");
    const ruined = bustOneOfThree();

    expect(rebuyPlayer(table, ruined, 19)).toHaveProperty("error"); // moins d'une grosse blind
    expect(rebuyPlayer(table, ruined, 99_999)).not.toHaveProperty("error");
    expect(seat(ruined)).toMatchObject({ chips: 500, status: "waiting" });
    expect(rebuyOffer(current(), ruined)).toBeNull();

    startNextHand(table);
    expect(["active", "folded", "all-in"]).toContain(seat(ruined).status);
    expect(current().players.filter((p) => p.chips + p.currentBet > 0)).toHaveLength(3);

    // Ruiné une seconde fois : plus d'offre, le rachat est déjà utilisé.
    const state = current();
    const i = state.players.findIndex((p) => p.id === ruined);
    state.players[i] = { ...state.players[i], chips: 0, currentBet: 0, status: "eliminated" };
    expect(rebuyOffer(state, ruined)).toBeNull();
    expect(rebuyPlayer(table, ruined, 300)).toHaveProperty("error");
  });

  it("hors d'une partie en cours, pas de rachat même ruiné", () => {
    play("a", "b", "c");
    const ruined = bustOneOfThree();
    expect(rebuyOffer({ ...current(), stage: "starting" }, ruined)).toBeNull();
    expect(rebuyOffer({ ...current(), stage: "lobby" }, ruined)).toBeNull();
  });

  it("partie finie : plus de rachat possible", () => {
    play("a", "b");
    while (current().players.every((p) => p.chips > 0)) {
      while (current().phase !== "showdown") applyPlayerAction(table, toAct(), { type: "all-in" });
      if (current().players.every((p) => p.chips > 0)) startNextHand(table);
    }
    const ruined = current().players.find((p) => p.chips === 0)!.id;
    startNextHand(table);
    concludeGame(table);
    expect(rebuyOffer(current(), ruined)).toBeNull();
    expect(rebuyPlayer(table, ruined, 300)).toHaveProperty("error");
  });
});
