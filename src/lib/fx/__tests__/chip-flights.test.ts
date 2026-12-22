import { describe, expect, it } from "vitest";
import { chipFlights, WIN_FLIGHT_DELAY_MS, type TableSnapshot } from "../chip-flights";
import { chipsFor } from "../../poker/chips";

const snap = (bets: Record<string, number>, winners: TableSnapshot["winners"] = null, handKey = "main-1"): TableSnapshot => ({
  handKey,
  bets,
  winners,
});

describe("jetons qui volent", () => {
  it("en fin de tour, chaque mise part vers le pot", () => {
    expect(chipFlights(snap({ a: 20, b: 20, c: 0 }), snap({ a: 0, b: 0, c: 0 }))).toEqual([
      { from: "bet:a", to: "pot", amount: 20, delayMs: 0 },
      { from: "bet:b", to: "pot", amount: 20, delayMs: 0 },
    ]);
  });

  it("une relance ne fait rien voler : la mise grandit sur place", () => {
    expect(chipFlights(snap({ a: 20, b: 40 }), snap({ a: 80, b: 40 }))).toEqual([]);
  });

  it("à la fin de la main, le pot part vers les gagnants, après les dernières mises", () => {
    const flights = chipFlights(snap({ a: 50, b: 50 }), snap({ a: 0, b: 0 }, [{ playerId: "a", amountWon: 300 }]));
    expect(flights).toContainEqual({ from: "pot", to: "seat:a", amount: 300, delayMs: WIN_FLIGHT_DELAY_MS });
    expect(flights.filter((f) => f.to === "pot")).toHaveLength(2);
  });

  it("pot partagé : un vol par gagnant, tout de suite s'il n'y avait plus de mise", () => {
    const flights = chipFlights(snap({}), snap({}, [{ playerId: "a", amountWon: 150 }, { playerId: "b", amountWon: 150 }]));
    expect(flights).toEqual([
      { from: "pot", to: "seat:a", amount: 150, delayMs: 0 },
      { from: "pot", to: "seat:b", amount: 150, delayMs: 0 },
    ]);
  });

  it("un gagnant qui ne touche rien ne reçoit pas de jetons", () => {
    expect(chipFlights(snap({}), snap({}, [{ playerId: "a", amountWon: 0 }]))).toEqual([]);
  });

  it("les gains ne volent qu'une fois, même si l'état est renvoyé", () => {
    const won = snap({}, [{ playerId: "a", amountWon: 150 }]);
    expect(chipFlights(won, won)).toEqual([]);
  });

  it("rien au premier état ni au début d'une nouvelle main", () => {
    expect(chipFlights(null, snap({ a: 20 }))).toEqual([]);
    expect(chipFlights(snap({ a: 20, b: 40 }), snap({ a: 0, b: 0 }, null, "main-2"))).toEqual([]);
  });
});

describe("jetons d'une mise", () => {
  it("un par un, des plus gros aux plus petits, limités", () => {
    expect(chipsFor(1130, 10)).toEqual([1000, 100, 25, 5]);
    expect(chipsFor(4, 10)).toEqual([1, 1, 1, 1]);
    expect(chipsFor(4000, 3)).toEqual([1000, 1000, 1000]);
    expect(chipsFor(0, 5)).toEqual([]);
  });
});
