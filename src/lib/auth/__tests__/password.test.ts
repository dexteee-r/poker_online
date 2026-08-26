import { describe, it, expect } from "vitest";
import { hashPassword, verifyPassword } from "../password";

describe("password", () => {
  it("should hash and verify a password", async () => {
    const password = "MonSuperMotDePasse123!";
    const hash = await hashPassword(password);

    expect(hash).not.toBe(password);
    expect(await verifyPassword(password, hash)).toBe(true);
  });

  it("should reject a wrong password", async () => {
    const hash = await hashPassword("correct");
    expect(await verifyPassword("wrong", hash)).toBe(false);
  });

  it("should produce different hashes for the same password", async () => {
    const password = "same";
    const h1 = await hashPassword(password);
    const h2 = await hashPassword(password);
    expect(h1).not.toBe(h2); // different salts
  });
});
