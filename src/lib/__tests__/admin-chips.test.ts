// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "./test-db";

const { db, cleanup } = createTestDb();
let role: string | null;
vi.mock("@/lib/db", () => ({ get prisma() { return db; } }));
vi.mock("@/lib/auth/session", () => ({ getSession: async () => role && { sub: "x", role } }));
const { POST } = await import("../../app/api/admin/chips/route");

const send = async (target: unknown, amount: unknown) => {
  const body = JSON.stringify({ target, amount });
  return (await POST(new Request("http://localhost/api/admin/chips", { method: "POST", body }))).status;
};
const chipsOf = async (id: string) => (await db.user.findUniqueOrThrow({ where: { id } })).chips;

afterAll(cleanup);
beforeEach(async () => {
  role = "admin";
  await db.user.deleteMany();
  for (const [id, name] of [["ana", "Ana"], ["sam1", "Sam"], ["sam2", "Sam"]]) {
    await db.user.create({ data: { id, name, email: `${id}@poker.test`, passwordHash: "x", chips: 1000 } });
  }
});

describe("ajout et retrait de jetons (ADMIN-2)", () => {
  it("ajoute par email, retire par nom, sans toucher aux autres", async () => {
    expect(await send("ana@poker.test", 500)).toBe(200);
    expect(await send(" Ana ", -200)).toBe(200);
    expect([await chipsOf("ana"), await chipsOf("sam1")]).toEqual([1300, 1000]);
  });

  it.each([null, "player"])("refusé si on n'est pas admin : %s", async (who) => {
    role = who;
    expect(await send("ana@poker.test", 500)).toBe(403);
    expect(await chipsOf("ana")).toBe(1000);
  });

  it("le solde ne passe jamais sous zéro, même avec deux retraits simultanés", async () => {
    expect(await send("Ana", -1001)).toBe(409);
    const statuses = await Promise.all([send("Ana", -600), send("Ana", -600)]);
    expect(statuses.sort()).toEqual([200, 409]);
    expect(await chipsOf("ana")).toBe(400);
  });

  it("refuse un joueur inconnu ou un nom porté par deux joueurs", async () => {
    expect(await send("personne", 10)).toBe(404);
    expect(await send("Sam", 10)).toBe(409);
    expect(await send("sam2@poker.test", 10)).toBe(200);
  });

  it("refuse de dépasser la limite d'un solde", async () => {
    await db.user.update({ where: { id: "ana" }, data: { chips: 1_000_000_000 } });
    expect(await send("Ana", 1)).toBe(409);
  });

  it.each([0, 1.5, "100", null, 1_000_001, -1_000_001])("refuse le montant %s", async (amount) => {
    expect(await send("Ana", amount)).toBe(400);
    expect(await chipsOf("ana")).toBe(1000);
  });

  it("refuse une cible non textuelle", async () => {
    expect(await send({ contains: "a" }, 10)).toBe(400);
  });
});
