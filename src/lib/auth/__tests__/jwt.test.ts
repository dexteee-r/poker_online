import { describe, it, expect } from "vitest";
import { signToken, verifyToken } from "../jwt";

describe("jwt", () => {
  const payload = {
    sub: "user-123",
    email: "test@poker.com",
    name: "TestUser",
    role: "player",
    pwd: "empreinte",
  };

  it("should sign and verify a token", async () => {
    const token = await signToken(payload);
    expect(typeof token).toBe("string");

    const decoded = await verifyToken(token);
    expect(decoded).not.toBeNull();
    expect(decoded!.sub).toBe("user-123");
    expect(decoded!.email).toBe("test@poker.com");
    expect(decoded!.role).toBe("player");
  });

  it("should reject an invalid token", async () => {
    const result = await verifyToken("invalid.token.here");
    expect(result).toBeNull();
  });

  it("should reject a tampered token", async () => {
    const token = await signToken(payload);
    const tampered = token.slice(0, -5) + "XXXXX";
    const result = await verifyToken(tampered);
    expect(result).toBeNull();
  });
});
