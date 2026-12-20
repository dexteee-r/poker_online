// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "../../__tests__/test-db";
import { authenticate, issueToken } from "../authenticate";
import { changeEmail } from "../change-email";

const { db, cleanup } = createTestDb();
afterAll(cleanup);

beforeEach(async () => {
  await db.user.deleteMany();
  await db.user.createMany({
    data: [
      { id: "admin", name: "Admin", email: "admin@poker.local", passwordHash: "h", role: "admin" },
      { id: "ana", name: "Ana", email: "ana@poker.test", passwordHash: "h" },
    ],
  });
});
const emailOf = async (id: string) => (await db.user.findUniqueOrThrow({ where: { id } })).email;

describe("changer l'email d'un compte", () => {
  it("remplace l'email sans toucher au reste ni couper la session", async () => {
    const token = await issueToken(await db.user.findUniqueOrThrow({ where: { id: "admin" } }));
    await changeEmail(db, "admin@poker.local", "  moi@exemple.be ");
    expect(await emailOf("admin")).toBe("moi@exemple.be");
    expect(await authenticate(db, token)).toMatchObject({ email: "moi@exemple.be", role: "admin" });
    expect(await emailOf("ana")).toBe("ana@poker.test");
  });

  it.each([
    ["compte inconnu", "inconnu@poker.local", "moi@exemple.be", /^Aucun compte/],
    ["email déjà pris", "admin@poker.local", "ana@poker.test", /^Un compte utilise déjà/],
    ["email invalide", "admin@poker.local", "pas-un-email", /^Email invalide/],
    ["email trop long", "admin@poker.local", "x".repeat(250) + "@a.be", /^Email invalide/],
  ])("refuse : %s", async (_label, from, to, error) => {
    await expect(changeEmail(db, from, to)).rejects.toThrow(error);
    expect(await emailOf("admin")).toBe("admin@poker.local");
    expect(await emailOf("ana")).toBe("ana@poker.test");
  });
});
