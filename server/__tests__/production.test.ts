// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "../../generated/prisma/client";
import { generatePassword, hashPassword } from "../../src/lib/auth/password";
import { getJwtSecret } from "../../src/lib/auth/secret";
import { getClientIp } from "../client-ip";
import { assertSafeForProduction } from "../production-checks";

const GOOD_SECRET = "x".repeat(32);
beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("JWT_SECRET", GOOD_SECRET);
});
afterEach(() => vi.unstubAllEnvs());

const dbWithAdmin = async (password: string) => {
  const admins = [{ email: "admin@poker.local", passwordHash: await hashPassword(password) }];
  return { user: { findMany: async () => admins } } as unknown as PrismaClient;
};

describe("secret des sessions", () => {
  it.each([["absent", ""], ["trop court", "x".repeat(31)], ["celui du dépôt", "fallback-secret-dev-only"]])(
    "refusé en production : %s",
    (_, secret) => {
      vi.stubEnv("JWT_SECRET", secret);
      expect(() => getJwtSecret()).toThrow("JWT_SECRET");
    }
  );

  it("facultatif en développement", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("JWT_SECRET", "");
    expect(getJwtSecret().length).toBeGreaterThan(0);
  });
});

describe("démarrage en production", () => {
  it("refusé tant que l'admin a le mot de passe de l'ancien seed", async () => {
    await expect(assertSafeForProduction(await dbWithAdmin("admin123"))).rejects.toThrow("set-password");
  });

  it("accepté avec un vrai secret et un mot de passe généré", async () => {
    await expect(assertSafeForProduction(await dbWithAdmin(generatePassword()))).resolves.toBeUndefined();
  });
});

describe("adresse du client", () => {
  const request = (forwarded?: string) =>
    ({ headers: { "x-forwarded-for": forwarded }, socket: { remoteAddress: "10.0.0.1" } }) as never;

  it("sans proxy, ignore ce que dit le client", () => {
    expect(getClientIp(request("1.2.3.4"), 0)).toBe("10.0.0.1");
  });

  it("derrière un proxy, ne croit que l'adresse ajoutée par lui", () => {
    expect(getClientIp(request("6.6.6.6, 1.2.3.4"), 1)).toBe("1.2.3.4");
    expect(getClientIp(request("6.6.6.6, 1.2.3.4, 10.0.0.2"), 2)).toBe("1.2.3.4");
    expect(getClientIp(request(), 1)).toBe("10.0.0.1");
  });
});
