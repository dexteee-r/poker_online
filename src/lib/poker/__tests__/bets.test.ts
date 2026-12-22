import { DEFAULT_TABLE_SETTINGS } from "../table-settings";
import { describe, expect, it } from "vitest";
import type { Player, PlayerAction, ServerGameState } from "../../types/game";
import { getBetToMatch, getPotRaise, getRaiseLimits } from "../bets";
import { applyAction, progressHand, startHand, validateAction } from "../game-state";

const player = (id: string, chips: number, currentBet = 0, status: Player["status"] = "active"): Player => ({
  id, name: id, chips, currentBet, status, hand: [], seatIndex: 0,
});

const flop = (minimumRaise: number, ...players: Player[]) => ({ players, minimumRaise, bigBlind: 20, phase: "flop" as const });

describe("getRaiseLimits", () => {
  it("Max est le tapis complet, blind déjà posée comprise", () => {
    const hero = player("a", 990, 10);
    expect(getRaiseLimits(hero, flop(40, hero, player("b", 980, 20)))).toEqual({ min: 40, max: 1000 });
  });

  it("un petit tapis peut relancer moins que le minimum", () => {
    const hero = player("a", 30);
    expect(getRaiseLimits(hero, flop(40, hero, player("b", 980, 20)))).toEqual({ min: 30, max: 30 });
  });

  it("pas de relance si on peut au mieux suivre, ou si personne ne peut répondre", () => {
    const short = player("a", 10, 990);
    expect(getRaiseLimits(short, flop(2000, short, player("b", 500, 1000)))).toBeNull();
    const rich = player("a", 900);
    expect(getRaiseLimits(rich, flop(100, rich, player("b", 0, 50, "all-in"), player("c", 800, 0, "folded")))).toBeNull();
  });
});

it("une relance d'un pot suit d'abord, puis ajoute le pot", () => {
  expect(getPotRaise(1, 30, 10, 20, { min: 40, max: 1000 })).toBe(60);
  expect(getPotRaise(0.25, 30, 10, 20, { min: 40, max: 1000 })).toBe(40); // remonté au minimum
  expect(getPotRaise(Infinity, 30, 10, 20, { min: 40, max: 1000 })).toBe(1000);
});

it("le serveur accepte toutes les relances proposées par l'écran", () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let checked = 0;

  for (let game = 0; game < 300; game++) {
    const count = 2 + Math.floor(random() * 5);
    const players = Array.from({ length: count }, (_, i) => ({
      ...player(`p${i}`, 15 + Math.floor(random() * 1500)),
      seatIndex: i,
    }));
    const base: ServerGameState = {
      id: "t", stage: "playing", gameId: "g", lastStandingId: null, phase: "waiting", players, communityCards: [],
      pot: 0, currentPlayerIndex: 0, dealerIndex: 0, smallBlind: 10, bigBlind: 20, minimumRaise: 20, deck: [],
      lastRaiseAmount: 20, lastAggressorIndex: -1, actedThisRound: [], committed: [], history: [], settings: DEFAULT_TABLE_SETTINGS,
    };
    let state = progressHand(startHand(base)).state;

    while (state.phase !== "showdown") {
      const hero = state.players[state.currentPlayerIndex];
      const highestBet = getBetToMatch(state);
      const toCall = highestBet - hero.currentBet;
      const pot = state.pot + state.players.reduce((sum, p) => sum + p.currentBet, 0);
      const limits = getRaiseLimits(hero, state);
      const raises: PlayerAction[] = [];
      for (const share of limits ? [0, 0.25, 0.5, 1, Infinity] : []) {
        const amount = getPotRaise(share, pot, Math.min(toCall, hero.chips), highestBet, limits!);
        raises.push({ type: "raise", amount });
        expect(validateAction(state, hero.id, { type: "raise", amount })).toEqual({ valid: true });
        checked++;
      }
      const options: PlayerAction[] = [toCall > 0 ? { type: "call" } : { type: "check" }, ...raises.slice(0, 4)];
      state = applyAction(state, hero.id, options[Math.floor(random() * options.length)]).state;
    }
  }
  expect(checked).toBeGreaterThan(2000);
});
