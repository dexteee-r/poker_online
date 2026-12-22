import { describe, expect, it } from "vitest";
import { toChipStacks } from "../chips";
import { currentHandRank } from "../current-hand";
import { DEFAULT_TABLE_SETTINGS, parseTableSettings, settingsFromQuery, settingsToQuery } from "../table-settings";
import type { Card } from "../../types/game";

describe("réglages d'une table", () => {
  const valid = { smallBlind: 25, bigBlind: 50, maxPlayers: 4, buyIn: 2000, turnSeconds: 45 };

  it("accepte une combinaison permise", () => {
    expect(parseTableSettings(valid)).toEqual(valid);
    expect(parseTableSettings(DEFAULT_TABLE_SETTINGS)).toEqual(DEFAULT_TABLE_SETTINGS);
  });

  it.each([
    ["blinds inconnues", { ...valid, smallBlind: 20, bigBlind: 50 }],
    ["7 places", { ...valid, maxPlayers: 7 }],
    ["1 place", { ...valid, maxPlayers: 1 }],
    ["mise inconnue", { ...valid, buyIn: 1500 }],
    ["mise sous 20 grosses blinds", { ...valid, smallBlind: 50, bigBlind: 100, buyIn: 1000 }],
    ["temps inconnu", { ...valid, turnSeconds: 5 }],
    ["texte au lieu d'un nombre", { ...valid, buyIn: "2000" }],
    ["champ manquant", { smallBlind: 25, bigBlind: 50, maxPlayers: 4, buyIn: 2000 }],
    ["null", null],
  ])("refuse : %s", (_label, raw) => {
    expect(parseTableSettings(raw)).toBeNull();
  });

  it("passe par l'adresse sans rien perdre", () => {
    expect(settingsFromQuery(settingsToQuery(valid))).toEqual(valid);
    expect(settingsFromQuery("?" + settingsToQuery(valid))).toEqual(valid);
  });

  it("sans réglages dans l'adresse : rien (on rejoint une table existante)", () => {
    expect(settingsFromQuery("")).toBeNull();
    expect(settingsFromQuery("?blinds=10-20&places=99&mise=1000&temps=30")).toBeNull();
  });
});

describe("jetons posés sur la table", () => {
  it("une pile par valeur, de la plus grosse à la plus petite", () => {
    expect(toChipStacks(1735)).toEqual([
      { value: 1000, count: 1 },
      { value: 500, count: 1 },
      { value: 100, count: 2 },
      { value: 25, count: 1 },
      { value: 5, count: 2 },
    ]);
  });

  it.each([0, -5, 0.5])("rien pour %s", (amount) => {
    expect(toChipStacks(amount)).toEqual([]);
  });

  it("la somme des piles vaut toujours la mise", () => {
    for (const amount of [1, 4, 20, 99, 1234, 99_999]) {
      expect(toChipStacks(amount).reduce((sum, s) => sum + s.value * s.count, 0)).toBe(amount);
    }
  });
});

describe("combinaison tenue en ce moment", () => {
  const c = (rank: Card["rank"], suit: Card["suit"]): Card => ({ rank, suit });

  it("avant le flop : paire ou carte haute", () => {
    expect(currentHandRank([c("9", "clubs"), c("9", "hearts")], [])).toBe("one_pair");
    expect(currentHandRank([c("A", "clubs"), c("K", "clubs")], [])).toBe("high_card");
  });

  it("après le flop : la meilleure main avec le tableau", () => {
    const flop = [c("2", "clubs"), c("7", "clubs"), c("J", "clubs")];
    expect(currentHandRank([c("A", "clubs"), c("K", "clubs")], flop)).toBe("flush");
    expect(currentHandRank([c("7", "hearts"), c("7", "spades")], flop)).toBe("three_of_a_kind");
  });

  it("sans cartes (spectateur) : rien", () => {
    expect(currentHandRank([], [c("2", "clubs"), c("7", "clubs"), c("J", "clubs")])).toBeNull();
  });
});
