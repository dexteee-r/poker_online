import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { cancelGame, cancelInterruptedGames, getPlayerSummary, openGame, rechargePlayer, settleGame } from "../ledger";
import { createTestDb } from "./test-db";

const { db, cleanup } = createTestDb();
afterAll(cleanup);

const chipsOf = async (id: string) => (await db.user.findUniqueOrThrow({ where: { id } })).chips;
beforeEach(async () => {
  await db.game.deleteMany();
  await db.user.deleteMany();
  for (const [id, chips] of [["a", 10000], ["b", 1000], ["pauvre", 999]] as const) {
    await db.user.create({ data: { id, email: `${id}@poker.test`, name: id, passwordHash: "x", chips } });
  }
});

const win = (gameId: string, a: number, b: number) => ({
  gameId,
  buyIn: 1000,
  winnerId: "a",
  results: [
    { playerId: "a", name: "a", finalChips: a, result: "win" as const },
    { playerId: "b", name: "b", finalChips: b, result: "loss" as const },
  ],
});

describe("openGame", () => {
  it("prélève la mise, et laisse de côté un solde insuffisant", async () => {
    const game = await openGame(db, "t", ["a", "b", "pauvre"]);
    expect(game?.paidIds.sort()).toEqual(["a", "b"]);
    expect([await chipsOf("a"), await chipsOf("b"), await chipsOf("pauvre")]).toEqual([9000, 0, 999]);
  });

  it("ne prélève rien si moins de 2 joueurs peuvent payer", async () => {
    expect(await openGame(db, "t", ["a", "pauvre"])).toBeNull();
    expect(await chipsOf("a")).toBe(10000);
    expect(await db.game.count()).toBe(0);
  });
});

describe("fin de partie", () => {
  it("verse les tapis et compte victoire et défaite, une seule fois", async () => {
    const { gameId } = (await openGame(db, "t", ["a", "b"]))!;
    await settleGame(db, win(gameId, 2000, 0));
    await settleGame(db, win(gameId, 2000, 0));
    expect([await chipsOf("a"), await chipsOf("b")]).toEqual([11000, 0]);
    expect(await getPlayerSummary(db, "a")).toMatchObject({ wins: 1, losses: 0, inGame: false });
    expect(await getPlayerSummary(db, "b")).toMatchObject({ wins: 0, losses: 1, canRecharge: true });
  });

  it("une partie annulée est remboursée et ne compte pas", async () => {
    const { gameId } = (await openGame(db, "t", ["a", "b"]))!;
    await cancelGame(db, gameId);
    await cancelGame(db, gameId);
    expect([await chipsOf("a"), await chipsOf("b")]).toEqual([10000, 1000]);
    expect(await getPlayerSummary(db, "a")).toMatchObject({ wins: 0, losses: 0 });
  });

  it("au redémarrage, rembourse les parties coupées mais pas les parties finies", async () => {
    const done = (await openGame(db, "fini", ["a", "b"]))!;
    await settleGame(db, win(done.gameId, 1000, 1000));
    await openGame(db, "coupé", ["a", "b"]);
    expect(await cancelInterruptedGames(db)).toBe(1);
    expect([await chipsOf("a"), await chipsOf("b")]).toEqual([10000, 1000]);
  });
});

describe("rechargePlayer", () => {
  it("recharge un solde insuffisant et le compte", async () => {
    expect(await rechargePlayer(db, "pauvre")).toBeNull();
    expect(await getPlayerSummary(db, "pauvre")).toMatchObject({ chips: 1999, recharges: 1, canRecharge: false });
  });

  it("refuse si le solde suffit", async () => {
    expect(await rechargePlayer(db, "b")).toBe("enough_chips");
    expect(await getPlayerSummary(db, "b")).toMatchObject({ chips: 1000, recharges: 0 });
  });

  it("refuse tant que la partie n'est pas finie", async () => {
    const { gameId } = (await openGame(db, "t", ["a", "b"]))!;
    expect(await rechargePlayer(db, "b")).toBe("in_game");
    await settleGame(db, win(gameId, 2000, 0));
    expect(await rechargePlayer(db, "b")).toBeNull();
    expect(await chipsOf("b")).toBe(1000);
  });

  it("un double clic ne recharge qu'une fois", async () => {
    await Promise.allSettled([rechargePlayer(db, "pauvre"), rechargePlayer(db, "pauvre")]);
    expect(await getPlayerSummary(db, "pauvre")).toMatchObject({ chips: 1999, recharges: 1 });
  });
});
