import { describe, it, expect } from "vitest";
import { generateInviteCode } from "../invite";

describe("generateInviteCode", () => {
  it("should return format VIP-XXXX-XXXX", () => {
    const code = generateInviteCode();
    expect(code).toMatch(/^VIP-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  });

  it("should generate unique codes", () => {
    const codes = new Set(Array.from({ length: 50 }, () => generateInviteCode()));
    expect(codes.size).toBe(50);
  });

  it("should not contain ambiguous characters (0, O, 1, I) in random parts", () => {
    for (let i = 0; i < 20; i++) {
      const code = generateInviteCode();
      const randomPart = code.replace("VIP-", ""); // remove prefix
      expect(randomPart).not.toMatch(/[01OI]/);
    }
  });
});
