import { describe, it, expect } from "vitest";
import {
  getNextToAct,
  isHandOver,
  isBettingRoundComplete,
  startHand,
  advancePhase,
  resolveShowdown,
  validateAction,
  applyAction,
} from "../game-state";
import { DEFAULT_TABLE_SETTINGS } from "../table-settings";
import type { Player, ServerGameState } from "../../types/game";

function makePlayer(overrides: Partial<Player> & { id: string; seatIndex: number }): Player {
  return {
    name: `Player ${overrides.id}`,
    chips: 1000,
    status: "active",
    hand: [],
    currentBet: 0,
    ...overrides,
  };
}

function makeState(overrides: Partial<ServerGameState> = {}): ServerGameState {
  const players: Player[] = overrides.players ?? [
    makePlayer({ id: "1", seatIndex: 0 }),
    makePlayer({ id: "2", seatIndex: 1 }),
    makePlayer({ id: "3", seatIndex: 2 }),
  ];
  return {
    id: "table-1",
    stage: "playing",
    gameId: "g1",
    lastStandingId: null,
    phase: "preflop",
    players,
    communityCards: [],
    pot: 0,
    currentPlayerIndex: 0,
    dealerIndex: 0,
    smallBlind: 10,
    bigBlind: 20,
    minimumRaise: 20,
    deck: [],
    lastRaiseAmount: 20,
    lastAggressorIndex: -1,
    actedThisRound: [],
    committed: [],
    history: [],
    settings: DEFAULT_TABLE_SETTINGS,
    ...overrides,
  };
}

// --- getNextToAct ---

describe("getNextToAct", () => {
  it("trouve le prochain joueur actif", () => {
    const players = [
      makePlayer({ id: "1", seatIndex: 0 }),
      makePlayer({ id: "2", seatIndex: 1, status: "folded" }),
      makePlayer({ id: "3", seatIndex: 2 }),
    ];
    expect(getNextToAct(players, 0)).toBe(2);
  });

  it("throw si personne n'est actif", () => {
    const players = [
      makePlayer({ id: "1", seatIndex: 0, status: "folded" }),
      makePlayer({ id: "2", seatIndex: 1, status: "all-in" }),
    ];
    expect(() => getNextToAct(players, 0)).toThrow();
  });
});

// --- isHandOver ---

describe("isHandOver", () => {
  it("faux s'il reste 2+ joueurs en lice", () => {
    const state = makeState();
    expect(isHandOver(state)).toBe(false);
  });

  it("vrai si un seul joueur reste (les autres ont foldé)", () => {
    const state = makeState({
      players: [
        makePlayer({ id: "1", seatIndex: 0 }),
        makePlayer({ id: "2", seatIndex: 1, status: "folded" }),
        makePlayer({ id: "3", seatIndex: 2, status: "folded" }),
      ],
    });
    expect(isHandOver(state)).toBe(true);
  });
});

// --- isBettingRoundComplete ---

describe("isBettingRoundComplete", () => {
  it("faux si tout le monde n'a pas encore agi", () => {
    const state = makeState({ actedThisRound: [0] });
    expect(isBettingRoundComplete(state)).toBe(false);
  });

  it("vrai quand tous les joueurs actifs ont égalisé et agi", () => {
    const players = [
      makePlayer({ id: "1", seatIndex: 0, currentBet: 20 }),
      makePlayer({ id: "2", seatIndex: 1, currentBet: 20 }),
      makePlayer({ id: "3", seatIndex: 2, currentBet: 20 }),
    ];
    const state = makeState({ players, actedThisRound: [0, 1, 2] });
    expect(isBettingRoundComplete(state)).toBe(true);
  });

  it("faux si les mises ne sont pas égalisées", () => {
    const players = [
      makePlayer({ id: "1", seatIndex: 0, currentBet: 40 }),
      makePlayer({ id: "2", seatIndex: 1, currentBet: 20 }),
    ];
    const state = makeState({ players, actedThisRound: [0, 1] });
    expect(isBettingRoundComplete(state)).toBe(false);
  });

  it("ignore les joueurs foldés/all-in pour le tour à agir", () => {
    // p1 a déjà suivi l'all-in de p3 (500) ; p2 a foldé. Seul p1 doit agir, et l'a fait.
    const players = [
      makePlayer({ id: "1", seatIndex: 0, currentBet: 500 }),
      makePlayer({ id: "2", seatIndex: 1, status: "folded" }),
      makePlayer({ id: "3", seatIndex: 2, status: "all-in", currentBet: 500 }),
    ];
    const state = makeState({ players, actedThisRound: [0] });
    expect(isBettingRoundComplete(state)).toBe(true);
  });
});

// --- startHand ---

describe("startHand", () => {
  it("distribue 2 cartes à chaque joueur actif et poste les blinds", () => {
    const state = makeState();
    const result = startHand(state);

    expect(result.phase).toBe("preflop");
    result.players.forEach((p) => expect(p.hand).toHaveLength(2));
    // Dealer=0, SB=1(10), BB=2(20)
    expect(result.players[1].currentBet).toBe(10);
    expect(result.players[2].currentBet).toBe(20);
    expect(result.currentPlayerIndex).toBe(0); // UTG = joueur après BB, retombe sur le dealer (3 joueurs)
    expect(result.communityCards).toHaveLength(0);
  });

  it("ne distribue pas de cartes aux joueurs éliminés", () => {
    const state = makeState({
      players: [
        makePlayer({ id: "1", seatIndex: 0 }),
        makePlayer({ id: "2", seatIndex: 1, status: "eliminated", chips: 0 }),
        makePlayer({ id: "3", seatIndex: 2 }),
      ],
    });
    const result = startHand(state);
    expect(result.players[1].hand).toHaveLength(0);
    expect(result.players[1].status).toBe("eliminated");
  });

  it("throw si moins de 2 joueurs non-éliminés", () => {
    const state = makeState({
      players: [
        makePlayer({ id: "1", seatIndex: 0 }),
        makePlayer({ id: "2", seatIndex: 1, status: "eliminated" }),
      ],
    });
    expect(() => startHand(state)).toThrow();
  });
});

// --- advancePhase ---

describe("advancePhase", () => {
  it("preflop -> flop : révèle 3 cartes, encaisse le pot, reset les mises", () => {
    const deck = Array.from({ length: 10 }, () => ({ rank: "2" as const, suit: "spades" as const }));
    const players = [
      makePlayer({ id: "1", seatIndex: 0, currentBet: 20 }),
      makePlayer({ id: "2", seatIndex: 1, currentBet: 20 }),
    ];
    const state = makeState({ players, deck, pot: 0 });
    const result = advancePhase(state);

    expect(result.phase).toBe("flop");
    expect(result.communityCards).toHaveLength(3);
    expect(result.pot).toBe(40);
    result.players.forEach((p) => expect(p.currentBet).toBe(0));
    expect(result.actedThisRound).toEqual([]);
  });

  it("river -> showdown", () => {
    const state = makeState({ phase: "river", deck: [] });
    const result = advancePhase(state);
    expect(result.phase).toBe("showdown");
  });
});

// --- resolveShowdown ---

describe("resolveShowdown", () => {
  it("attribue le pot au seul joueur restant sans évaluer sa main (victoire par fold)", () => {
    const players = [
      makePlayer({ id: "1", seatIndex: 0, currentBet: 30, chips: 970 }),
      makePlayer({ id: "2", seatIndex: 1, status: "folded", currentBet: 0, chips: 970 }),
    ];
    const state = makeState({ players, pot: 60 });
    const { state: finalState, result } = resolveShowdown(state);

    expect(result.winners).toHaveLength(1);
    expect(result.winners[0].playerId).toBe("1");
    expect(result.winners[0].amountWon).toBe(90); // 60 + 30 de la dernière rue
    expect(result.winners[0].hand).toBeUndefined();
    expect(finalState.players[0].chips).toBe(1060); // 970 + 90
    expect(finalState.pot).toBe(0);
  });
});

// --- validateAction ---

describe("validateAction", () => {
  it("refuse si ce n'est pas le tour du joueur", () => {
    const state = makeState({ currentPlayerIndex: 1 });
    const result = validateAction(state, "1", { type: "fold" });
    expect(result.valid).toBe(false);
  });

  it("autorise le fold", () => {
    const state = makeState();
    expect(validateAction(state, "1", { type: "fold" }).valid).toBe(true);
  });

  it("refuse le check s'il y a une mise à suivre", () => {
    const players = [
      makePlayer({ id: "1", seatIndex: 0, currentBet: 0 }),
      makePlayer({ id: "2", seatIndex: 1, currentBet: 20 }),
    ];
    const state = makeState({ players, currentPlayerIndex: 0 });
    expect(validateAction(state, "1", { type: "check" }).valid).toBe(false);
  });

  it("refuse une relance sous le minimum légal", () => {
    const state = makeState({ lastRaiseAmount: 20 });
    // highestBet = 0 (personne n'a encore misé), minRaiseTo = 0 + 20 = 20
    const result = validateAction(state, "1", { type: "raise", amount: 15 });
    expect(result.valid).toBe(false);
  });

  it("autorise une relance all-in qui dépasse la mise mais pas la relance minimale légale", () => {
    // highestBet=20, minRaiseTo=40 (lastRaiseAmount=20), mais p1 n'a que 25 jetons :
    // il peut relancer à 25 (tout son tapis) même si c'est sous le minimum légal de 40.
    const players = [
      makePlayer({ id: "1", seatIndex: 0, chips: 25, currentBet: 0 }),
      makePlayer({ id: "2", seatIndex: 1, currentBet: 20 }),
    ];
    const state = makeState({ players, currentPlayerIndex: 0, lastRaiseAmount: 20 });
    const result = validateAction(state, "1", { type: "raise", amount: 25 });
    expect(result.valid).toBe(true);
  });

  it("refuse une relance en dessous de la mise à suivre (doit passer par all-in)", () => {
    const players = [
      makePlayer({ id: "1", seatIndex: 0, chips: 5, currentBet: 0 }),
      makePlayer({ id: "2", seatIndex: 1, currentBet: 20 }),
    ];
    const state = makeState({ players, currentPlayerIndex: 0, lastRaiseAmount: 20 });
    const result = validateAction(state, "1", { type: "raise", amount: 5 });
    expect(result.valid).toBe(false);
    expect(validateAction(state, "1", { type: "all-in" }).valid).toBe(true);
  });
});

// --- applyAction ---

describe("applyAction", () => {
  it("fold : joueur passe au statut folded, tour au suivant", () => {
    const state = makeState();
    const { state: next } = applyAction(state, "1", { type: "fold" });
    expect(next.players[0].status).toBe("folded");
    expect(next.currentPlayerIndex).toBe(1);
  });

  it("le pot est distribué (fold) quand il ne reste qu'un joueur", () => {
    const players = [
      makePlayer({ id: "1", seatIndex: 0 }),
      makePlayer({ id: "2", seatIndex: 1, status: "folded" }),
      makePlayer({ id: "3", seatIndex: 2, currentBet: 20, chips: 980 }),
    ];
    const state = makeState({ players, currentPlayerIndex: 0, pot: 20 });
    const { state: next, handResult } = applyAction(state, "1", { type: "fold" });

    expect(next.phase).toBe("showdown");
    expect(handResult).toBeDefined();
    expect(handResult!.winners[0].playerId).toBe("3");
  });

  it("call : égalise la mise et fait avancer la rue si le tour est complet", () => {
    const players = [
      makePlayer({ id: "1", seatIndex: 0, currentBet: 0 }),
      makePlayer({ id: "2", seatIndex: 1, currentBet: 20 }),
    ];
    const deck = Array.from({ length: 10 }, () => ({ rank: "2" as const, suit: "spades" as const }));
    const state = makeState({
      players,
      currentPlayerIndex: 0,
      actedThisRound: [1],
      deck,
    });
    const { state: next } = applyAction(state, "1", { type: "call" });

    expect(next.players[0].currentBet).toBe(0); // reset car la rue a avancé
    expect(next.phase).toBe("flop");
  });

  it("raise : met à jour lastRaiseAmount et rend la main au joueur suivant", () => {
    const state = makeState({ phase: "flop" }); // aucune mise en cours : impossible avant le flop
    const { state: next } = applyAction(state, "1", { type: "raise", amount: 60 });
    expect(next.players[0].currentBet).toBe(60);
    expect(next.lastRaiseAmount).toBe(60); // 60 - highestBet(0)
    expect(next.currentPlayerIndex).toBe(1);
  });

  it("throw si l'action est invalide", () => {
    const state = makeState({ currentPlayerIndex: 1 });
    expect(() => applyAction(state, "1", { type: "fold" })).toThrow();
  });
});
