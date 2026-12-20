// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "./test-db";

const { db, cleanup } = createTestDb();
let role: string | null;
vi.mock("@/lib/db", () => ({ get prisma() { return db; } }));
vi.mock("@/lib/auth/session", () => ({ getSession: async () => role && { sub: "x", role } }));
const { GET, POST } = await import("../../app/api/admin/invite/route");

afterAll(cleanup);
beforeEach(async () => {
  role = "admin";
  await db.inviteToken.deleteMany();
});

describe("codes d'invitation de l'admin", () => {
  it("liste seulement les codes utilisables, le plus récent d'abord", async () => {
    const later = new Date(Date.now() + 60_000);
    const day = (n: number) => new Date(2026, 0, n);
    await db.inviteToken.createMany({
      data: [
        { token: "VIEUX", expiresAt: later, createdAt: day(1) },
        { token: "RECENT", expiresAt: later, createdAt: day(2) },
        { token: "UTILISE", expiresAt: later, usedAt: new Date() },
        { token: "EXPIRE", expiresAt: new Date(Date.now() - 1) },
      ],
    });
    const { data } = await (await GET()).json();
    expect(data.map((i: { token: string }) => i.token)).toEqual(["RECENT", "VIEUX"]);
  });

  it("un code créé apparaît dans la liste, valable 7 jours", async () => {
    const created = (await (await POST()).json()).data;
    expect((await (await GET()).json()).data).toEqual([created]);
    const days = (Date.parse(created.expiresAt) - Date.now()) / 86_400_000;
    expect(days).toBeCloseTo(7, 2);
  });

  it.each([null, "player"])("refusé si on n'est pas admin : %s", async (who) => {
    role = who;
    expect((await GET()).status).toBe(403);
    expect((await POST()).status).toBe(403);
    expect(await db.inviteToken.count()).toBe(0);
  });
});
