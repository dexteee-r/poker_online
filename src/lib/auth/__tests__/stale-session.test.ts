// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "../../__tests__/test-db";

const { db, cleanup } = createTestDb();
const deleteSession = vi.fn();
let session: { sub: string } | null;
vi.mock("@/lib/db", () => ({ get prisma() { return db; } }));
vi.mock("@/lib/auth/session", () => ({ getSession: async () => session, deleteSession }));
const me = await import("../../../app/api/auth/me/route");
const summary = await import("../../../app/api/player/summary/route");

afterAll(cleanup);
beforeEach(async () => {
  deleteSession.mockClear();
  await db.user.deleteMany();
  await db.user.create({ data: { id: "ana", name: "Ana", email: "ana@poker.test", passwordHash: "x" } });
});

describe.each([["me", me.GET], ["summary", summary.GET]])("session sans compte (BUG-25) : %s", (_name, GET) => {
  it("ferme la session si le compte n'existe plus", async () => {
    session = { sub: "disparu" };
    expect((await GET()).status).toBe(401);
    expect(deleteSession).toHaveBeenCalledOnce();
  });

  it("garde la session d'un compte qui existe", async () => {
    session = { sub: "ana" };
    expect((await GET()).status).toBe(200);
    expect(deleteSession).not.toHaveBeenCalled();
  });
});
