import { expect, it } from "vitest";
import { evaluateHand } from "../hand-evaluator";
import { HAND_GUIDE } from "../hand-guide";

it.each(HAND_GUIDE)("$rank : l'exemple et la puissance sont ceux du moteur de jeu", ({ rank, power, example }) => {
  expect(evaluateHand(example)).toMatchObject({ rank, rankValue: power });
});

it("présente les 10 combinaisons de la plus forte à la plus faible", () => {
  expect(HAND_GUIDE.map((h) => h.power)).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
});
