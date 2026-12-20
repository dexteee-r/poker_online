// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "../../src/lib/__tests__/test-db";
import { authenticate, issueToken } from "../../src/lib/auth/authenticate";
import { signToken } from "../../src/lib/auth/jwt";
import { readJson } from "../../src/lib/read-json";
import { isSameOrigin } from "../same-origin";

const { db, cleanup } = createTestDb();
afterAll(cleanup);

describe("une session suit l'état réel du compte", () => {
  let token: string;
  beforeEach(async () => {
    await db.user.deleteMany();
    const user = await db.user.create({
      data: { id: "ana", name: "Ana", email: "ana@poker.test", passwordHash: "hash-1", role: "admin" },
    });
    token = await issueToken(user);
  });
  const change = (data: object) => db.user.update({ where: { id: "ana" }, data });

  it("valable tant que rien ne change", async () => {
    expect(await authenticate(db, token)).toEqual({ sub: "ana", email: "ana@poker.test", name: "Ana", role: "admin" });
  });

  it("coupée quand le mot de passe change", async () => {
    await change({ passwordHash: "hash-2" });
    expect(await authenticate(db, token)).toBeNull();
  });

  it("perd les droits admin dès que le rôle est retiré", async () => {
    await change({ role: "player" });
    expect((await authenticate(db, token))?.role).toBe("player");
  });

  it("coupée quand le compte est supprimé", async () => {
    await db.user.deleteMany();
    expect(await authenticate(db, token)).toBeNull();
  });

  it("refuse un jeton sans empreinte de mot de passe", async () => {
    const old = await signToken({ sub: "ana", email: "", name: "", role: "admin" } as never);
    expect(await authenticate(db, old)).toBeNull();
  });
});

describe("origine des requêtes", () => {
  it.each([
    [true, undefined, "poker.be"], // pas une page web (curl, application)
    [true, "https://poker.be", "poker.be"],
    [true, "https://poker.be:8443", "poker.be:8443"],
    [false, "https://autre.poker.be", "poker.be"],
    [false, "https://poker.be.pirate.com", "poker.be"],
    [false, "null", "poker.be"],
    [false, "https://poker.be", undefined],
  ])("%s : origine %s, site %s", (expected, origin, host) => {
    expect(isSameOrigin({ headers: { origin, host } })).toBe(expected);
  });
});

describe("lecture d'un corps JSON", () => {
  const read = (body?: string) => readJson(new Request("http://localhost", { method: "POST", body }));

  it("lit un objet, accents compris", async () => {
    expect(await read('{"nom":"Zoé"}')).toEqual({ nom: "Zoé" });
  });

  it.each([["trop gros", JSON.stringify({ a: "x".repeat(17_000) })], ["invalide", "{"], ["pas un objet", "3"], ["null", "null"], ["absent", undefined]])(
    "rend null : %s",
    async (_label, body) => {
      expect(await read(body)).toBeNull();
    }
  );
});
