import { describe, expect, it } from "vitest";
import { MAX_SEAT_NOTICES, pushNotice, seatNoticeText, type DisplayedNotice } from "../seat-notices";

describe("annonces d'arrivée et de départ (WS-4)", () => {
  it("dit qui arrive et qui part", () => {
    expect(seatNoticeText("joined", { playerId: "1", name: "Cleo" })).toBe("Cleo a rejoint la table");
    expect(seatNoticeText("left", { playerId: "1", name: "Bob" })).toBe("Bob a quitté la table");
  });

  it("sans nom connu, parle d'un joueur", () => {
    expect(seatNoticeText("left", { playerId: "1" })).toBe("Un joueur a quitté la table");
    expect(seatNoticeText("joined", { playerId: "1", name: "  " })).toBe("Un joueur a rejoint la table");
  });

  it("garde seulement les plus récentes", () => {
    let list: DisplayedNotice[] = [];
    for (let key = 1; key <= 5; key++) list = pushNotice(list, { key, kind: "left", text: `${key}` });
    expect(list.map((n) => n.key)).toEqual([3, 4, 5]);
    expect(list).toHaveLength(MAX_SEAT_NOTICES);
  });
});
