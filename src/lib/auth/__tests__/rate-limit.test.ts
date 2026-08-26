import { describe, it, expect, beforeEach, vi } from "vitest";

// We need to re-import after resetting modules to get a fresh store
let checkRateLimit: typeof import("../rate-limit").checkRateLimit;
let resetRateLimit: typeof import("../rate-limit").resetRateLimit;

describe("rate-limit", () => {
  beforeEach(async () => {
    vi.resetModules();
    const mod = await import("../rate-limit");
    checkRateLimit = mod.checkRateLimit;
    resetRateLimit = mod.resetRateLimit;
  });

  it("should allow requests under the limit", () => {
    const result = checkRateLimit("test-ip");
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(9);
  });

  it("should block after 10 attempts", () => {
    for (let i = 0; i < 10; i++) {
      checkRateLimit("flood-ip");
    }
    const result = checkRateLimit("flood-ip");
    expect(result.allowed).toBe(false);
    expect(result.remaining).toBe(0);
  });

  it("should track different keys independently", () => {
    for (let i = 0; i < 10; i++) {
      checkRateLimit("ip-a");
    }
    const resultA = checkRateLimit("ip-a");
    const resultB = checkRateLimit("ip-b");
    expect(resultA.allowed).toBe(false);
    expect(resultB.allowed).toBe(true);
  });

  it("should reset after calling resetRateLimit", () => {
    for (let i = 0; i < 10; i++) {
      checkRateLimit("reset-ip");
    }
    expect(checkRateLimit("reset-ip").allowed).toBe(false);

    resetRateLimit("reset-ip");
    expect(checkRateLimit("reset-ip").allowed).toBe(true);
  });
});
