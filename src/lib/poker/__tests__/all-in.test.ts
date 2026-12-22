import { DEFAULT_TABLE_SETTINGS } from "../table-settings";
import { describe, it, expect } from "vitest";
import { applyAction, progressHand, resolveShowdown, startHand, validateAction } from "../game-state";
import { getBetToMatch, getRaiseLimits } from "../bets";
import type { Card, Player, PlayerAction, ServerGameState } from "../../types/game";

const c = (rank: Card["rank"], suit: Card["suit"]): Card => ({ rank, suit });

const ACES = [c("A", "clubs"), c("A", "spades")];
const KINGS = [c("K", "clubs"), c("K", "spades")];
const QUEENS = [c("Q", "clubs"), c("Q", "spades")];
// Tableau neutre : aucune suite ni couleur possible, la meilleure paire gagne.
const BOARD = [c("2", "clubs"), c("7", "diamonds"), c("9", "spades"), c("J", "hearts"), c("3", "clubs")];
// Quinte royale au tableau : tout le monde partage.
const SPLIT_BOARD = [c("10", "hearts"), c("J", "hearts"), c("Q", "hearts"), c("K", "hearts"), c("A", "hearts")];

function seat(i: number, overrides: Partial<Player> = {}): Player {
  return { id: `p${i}`, name: `P${i}`, chips: 1000, status: "active", hand: [], currentBet: 0, seatIndex: i, ...overrides };
}

function makeState(players: Player[], overrides: Partial<ServerGameState> = {}): ServerGameState {
  return {
    id: "t", stage: "playing", gameId: "g1", lastStandingId: null, phase: "preflop", players, communityCards: [], pot: 0, currentPlayerIndex: 0, dealerIndex: 0,
    smallBlind: 10, bigBlind: 20, minimumRaise: 20, deck: [], lastRaiseAmount: 20, lastAggressorIndex: -1,
    actedThisRound: [], committed: [], history: [], settings: DEFAULT_TABLE_SETTINGS, ...overrides,
  };
}

const chips = (s: ServerGameState) => s.players.map((p) => p.chips);
const totalChips = (s: ServerGameState) => s.pot + s.players.reduce((sum, p) => sum + p.chips + p.currentBet, 0);

describe("all-in suivi (BUG-01)", () => {
  it("2 joueurs all-in : les 5 cartes communes sortent et la main se règle", () => {
    let state = startHand(makeState([seat(0), seat(1)]));
    state = applyAction(state, "p0", { type: "all-in" }).state;
    const { state: end, handResult } = applyAction(state, "p1", { type: "call" });

    expect(end.phase).toBe("showdown");
    expect(end.communityCards).toHaveLength(5);
    expect(handResult?.revealedHands).toHaveLength(2);
    expect(totalChips(end)).toBe(2000);
  });

  it("un seul joueur a encore des jetons : il n'a plus à parler seul", () => {
    let state = startHand(makeState([seat(0, { chips: 1000 }), seat(1, { chips: 300 })]));
    state = applyAction(state, "p0", { type: "raise", amount: 300 }).state;
    const { state: end } = applyAction(state, "p1", { type: "call" });
    expect(end.phase).toBe("showdown");
    expect(totalChips(end)).toBe(1300);
  });

  it("un 3e joueur avec des jetons garde son choix face à deux all-in", () => {
    let state = startHand(makeState([seat(0), seat(1), seat(2, { chips: 2000 })]));
    state = applyAction(state, "p0", { type: "all-in" }).state;
    state = applyAction(state, "p1", { type: "call" }).state;
    expect(state.phase).toBe("preflop");
    expect(state.currentPlayerIndex).toBe(2);
  });

  it("les blinds mettent les deux joueurs all-in : la main se règle toute seule", () => {
    const dealt = startHand(makeState([seat(0, { chips: 10 }), seat(1, { chips: 20 })]));
    const { state: end, handResult } = progressHand(dealt);
    expect(end.phase).toBe("showdown");
    expect(handResult).toBeDefined();
    expect(totalChips(end)).toBe(30);
  });

  it("un all-in trop court ne réduit pas la relance minimum suivante", () => {
    const state = makeState([seat(0, { chips: 110 }), seat(1, { currentBet: 100, chips: 900 }), seat(2)], { lastRaiseAmount: 80 });
    expect(applyAction(state, "p0", { type: "raise", amount: 110 }).state.lastRaiseAmount).toBe(80);
  });
});

describe("grosse blind trop courte (BUG-20)", () => {
  // Dealer p0, petite blind p1 (10), grosse blind p2 qui n'a que 5 jetons.
  const deal = (dealerChips = 1000) => startHand(makeState([seat(0, { chips: dealerChips }), seat(1), seat(2, { chips: 5 })]));

  it("les autres suivent quand même 20, et relancent à 40 au moins", () => {
    const start = deal();
    expect(start.minimumRaise).toBe(40);
    expect(validateAction(start, "p0", { type: "raise", amount: 39 }).valid).toBe(false);

    const called = applyAction(start, "p0", { type: "call" }).state;
    expect(called.players[0].currentBet).toBe(20);
    expect(validateAction(called, "p1", { type: "check" }).valid).toBe(false);

    const flop = applyAction(called, "p1", { type: "call" }).state;
    expect(flop).toMatchObject({ phase: "flop", pot: 45 });
    expect(getBetToMatch(flop)).toBe(0);
  });

  it("un tapis sous la blind ne peut que suivre, et l'écran est d'accord avec le serveur", () => {
    const start = deal(15);
    expect(getRaiseLimits(start.players[0], start)).toBeNull();
    expect(validateAction(start, "p0", { type: "raise", amount: 15 }).valid).toBe(false);
    const after = applyAction(start, "p0", { type: "call" }).state;
    // p1 est seul face à deux tapis : il complète à 15, pas à 20.
    expect(after).toMatchObject({ phase: "preflop", currentPlayerIndex: 1 });
    expect(getBetToMatch(after)).toBe(15);
  });

  it("à deux joueurs, la petite blind couvre déjà : rien à compléter", () => {
    const { state, handResult } = progressHand(startHand(makeState([seat(0), seat(1, { chips: 5 })])));
    expect(handResult).toBeDefined();
    expect(totalChips(state)).toBe(1005);
  });
});

describe("side pots (BUG-05 / ENGINE-6)", () => {
  const showdown = (players: Player[], extra: Partial<ServerGameState> = {}) =>
    resolveShowdown(makeState(players, { phase: "showdown", communityCards: BOARD, ...extra }));
  const allIn = (i: number, bet: number, hand: Card[]) => seat(i, { chips: 0, status: "all-in", currentBet: bet, hand });

  it("le petit tapis gagne seulement le pot principal", () => {
    const { state, result } = showdown([allIn(0, 100, ACES), allIn(1, 1000, KINGS), allIn(2, 1000, QUEENS)]);
    expect(chips(state)).toEqual([300, 1800, 0]);
    expect(result.winners.map((w) => [w.playerId, w.amountWon])).toEqual([["p0", 300], ["p1", 1800]]);
  });

  it("trois tapis différents : chaque étage va au bon joueur", () => {
    const { state } = showdown([allIn(0, 100, ACES), allIn(1, 300, KINGS), allIn(2, 500, QUEENS)]);
    expect(chips(state)).toEqual([300, 400, 200]);
  });

  it("la mise non suivie est rendue, sans compter comme un gain", () => {
    const { state, result } = showdown([allIn(0, 1000, QUEENS), allIn(1, 300, ACES)]);
    expect(chips(state)).toEqual([700, 600]);
    expect(result.winners).toHaveLength(1);
    expect(result.winners[0]).toMatchObject({ playerId: "p1", amountWon: 600 });
  });

  it("les jetons d'un joueur couché restent dans les pots", () => {
    const folded = seat(2, { chips: 800, status: "folded", currentBet: 200 });
    const { state } = showdown([allIn(0, 100, ACES), allIn(1, 400, KINGS), folded]);
    // Pot principal 3x100 ; étage suivant 100 du couché + 100 de p1 ; 200 non suivis rendus à p1.
    expect(chips(state)).toEqual([300, 400, 800]);
  });

  it("compte aussi les mises des rues précédentes", () => {
    const { state } = showdown([allIn(0, 0, ACES), allIn(1, 500, KINGS), allIn(2, 500, QUEENS)], { pot: 300, committed: [100, 100, 100] });
    expect(chips(state)).toEqual([300, 1000, 0]);
  });

  it("pot partagé impair : aucun jeton perdu (BUG-16)", () => {
    const players = [seat(0, { currentBet: 25, hand: KINGS }), seat(1, { currentBet: 25, hand: QUEENS }), seat(2, { currentBet: 25, status: "folded" })];
    const { state } = showdown(players, { communityCards: SPLIT_BOARD });
    // 75 à partager ; le jeton impair va au premier gagnant après le dealer (siège 0), donc p1.
    expect(chips(state)).toEqual([1037, 1038, 1000]);
  });
});

describe("joueur ruiné (BUG-06)", () => {
  it("ne reçoit plus de cartes et passe éliminé", () => {
    const state = startHand(makeState([seat(0), seat(1, { chips: 0, status: "all-in" }), seat(2)]));
    expect(state.players[1]).toMatchObject({ status: "eliminated", hand: [] });
    expect(state.players.filter((p) => p.hand.length === 2)).toHaveLength(2);
  });

  it("refuse de démarrer s'il ne reste qu'un joueur avec des jetons", () => {
    expect(() => startHand(makeState([seat(0), seat(1, { chips: 0 })]))).toThrow();
  });
});

describe("actions malformées (BUG-04)", () => {
  const state = makeState([seat(0), seat(1, { currentBet: 20 })]);
  it.each([
    ["texte", { type: "raise", amount: "abc" }],
    ["nombre en texte", { type: "raise", amount: "50" }],
    ["montant absent", { type: "raise" }],
    ["NaN", { type: "raise", amount: NaN }],
    ["décimal", { type: "raise", amount: 40.5 }],
    ["infini", { type: "raise", amount: Infinity }],
    ["type inconnu", { type: "hack" }],
    ["null", null],
    ["texte brut", "fold"],
  ])("refuse : %s", (_label, action) => {
    expect(validateAction(state, "p0", action as PlayerAction).valid).toBe(false);
  });

  it("accepte toujours une relance entière légale", () => {
    expect(validateAction(state, "p0", { type: "raise", amount: 40 }).valid).toBe(true);
  });
});
