// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "../../__tests__/test-db";

const { db, cleanup } = createTestDb();
afterAll(cleanup);

const session = vi.hoisted(() => ({ current: null as { sub: string } | null }));
vi.mock("@/lib/db", () => ({ prisma: db }));
vi.mock("@/lib/auth/session", () => ({ getSession: async () => session.current }));
const { renamePlayer } = await import("../rename");
const { POST } = await import("../../../app/api/player/name/route");

beforeEach(async () => {
  session.current = { sub: "ana" };
  await db.user.deleteMany();
  await db.user.createMany({
    data: [
      { id: "ana", name: "Ana", email: "ana@poker.test", passwordHash: "h" },
      { id: "bob", name: "Bob", email: "bob@poker.test", passwordHash: "h" },
    ],
  });
});
const nameOf = async (id: string) => (await db.user.findUniqueOrThrow({ where: { id } })).name;
const rename = async (name: unknown) =>
  (await POST(new Request("http://localhost/api/player/name", { method: "POST", body: JSON.stringify({ name }) }))).status;

describe("changer de pseudo", () => {
  it("enregistre le nouveau pseudo, espaces en trop retirés", async () => {
    expect(await rename("  Zoé   la   Reine ")).toBe(200);
    expect(await nameOf("ana")).toBe("Zoé la Reine");
    expect(await nameOf("bob")).toBe("Bob");
  });

  it("garde son propre pseudo en changeant juste les majuscules", async () => {
    expect(await rename("ANA")).toBe(200);
    expect(await nameOf("ana")).toBe("ANA");
  });

  it.each([
    ["pris par un autre", "Bob", 409],
    ["pris, majuscules différentes", "bOB", 409],
    ["trop court", "A", 400],
    ["trop long", "x".repeat(31), 400],
    ["symboles", "<script>", 400],
    ["caractère invisible", "Ana\u200b", 400],
    ["pas du texte", { a: 1 }, 400],
  ])("refuse : %s", async (_label, name, status) => {
    expect(await rename(name)).toBe(status);
    expect(await nameOf("ana")).toBe("Ana");
  });

  it("refuse sans session", async () => {
    session.current = null;
    expect(await rename("Zoé")).toBe(401);
    expect(await nameOf("ana")).toBe("Ana");
  });

  it("refuse un compte disparu", async () => {
    expect(await renamePlayer(db, "fantome", "Casper")).toEqual({ refusal: "not_found" });
  });
});
