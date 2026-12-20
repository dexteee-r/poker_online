// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "../../__tests__/test-db";

const { db, cleanup } = createTestDb();
vi.mock("@/lib/db", () => ({ get prisma() { return db; } }));
vi.mock("@/lib/auth/session", () => ({ createSession: vi.fn() }));
const { POST } = await import("../../../app/api/auth/register/route");

const INVITE = "VIP-AAAA-BBBB";
let ip = 0;
const register = async (body: object) => {
  const request = new Request("http://localhost/api/auth/register", {
    method: "POST",
    headers: { "x-poker-client-ip": `test-${ip++}` }, // une adresse par essai : la limite n'est pas le sujet ici
    body: JSON.stringify({ email: "ana@poker.test", password: "secret12", confirmPassword: "secret12", inviteToken: INVITE, ...body }),
  });
  return (await POST(request)).status;
};

afterAll(cleanup);
beforeEach(async () => {
  await db.user.deleteMany();
  await db.inviteToken.deleteMany();
  await db.inviteToken.create({ data: { token: INVITE, expiresAt: new Date(Date.now() + 60_000) } });
});

describe("inscription sur invitation (BUG-23)", () => {
  it("5 demandes simultanées avec la même invitation : un seul compte", async () => {
    const statuses = await Promise.all([1, 2, 3, 4, 5].map((i) => register({ email: `j${i}@poker.test` })));
    expect(statuses.sort()).toEqual([200, 400, 400, 400, 400]);
    expect(await db.user.count()).toBe(1);
  });

  it("un email déjà pris ne gaspille pas l'invitation", async () => {
    await db.user.create({ data: { email: "ana@poker.test", name: "Ana", passwordHash: "x" } });
    expect(await register({})).toBe(409);
    expect(await register({ email: "ben@poker.test" })).toBe(200);
  });

  it("refuse une invitation expirée ou inconnue", async () => {
    expect(await register({ inviteToken: "VIP-XXXX-XXXX" })).toBe(400);
    await db.inviteToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1) } });
    expect(await register({})).toBe(400);
    expect(await db.user.count()).toBe(0);
  });

  it.each([
    ["email", { email: { contains: "a" } }],
    ["mot de passe", { password: 1234567, confirmPassword: 1234567 }],
    ["invitation", { inviteToken: ["VIP"] }],
    ["nom", { name: { a: 1 } }],
    ["nom trop long", { name: "x".repeat(31) }],
    ["email trop long", { email: "x".repeat(250) + "@a.be" }],
    ["email sans @", { email: "ana" }],
    ["mot de passe court", { password: "1234567", confirmPassword: "1234567" }],
    ["corps géant", { name: "x".repeat(20_000) }],
  ])("refuse proprement un champ invalide : %s", async (_label, fields) => {
    expect(await register(fields)).toBe(400);
    expect((await db.inviteToken.findFirstOrThrow()).usedAt).toBeNull();
  });
});
