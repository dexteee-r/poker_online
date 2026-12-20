import { describe, it, expect, beforeEach, vi } from "vitest";

// We need to re-import after resetting modules to get a fresh store
let checkRateLimit: typeof import("../rate-limit").checkRateLimit;
let refundAttempt: typeof import("../rate-limit").refundAttempt;

describe("rate-limit", () => {
  beforeEach(async () => {
    vi.resetModules();
    const mod = await import("../rate-limit");
    checkRateLimit = mod.checkRateLimit;
    refundAttempt = mod.refundAttempt;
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

  it("une connexion réussie n'efface pas les échecs précédents", () => {
    for (let i = 0; i < 9; i++) checkRateLimit("ip");
    expect(checkRateLimit("ip").allowed).toBe(true); // 10e : réussie
    refundAttempt("ip");
    expect(checkRateLimit("ip").allowed).toBe(true); // reprend la place de la réussie
    expect(checkRateLimit("ip").allowed).toBe(false);
  });

  it("se débloque après 15 minutes", () => {
    vi.useFakeTimers();
    for (let i = 0; i < 11; i++) checkRateLimit("ip");
    expect(checkRateLimit("ip").allowed).toBe(false);
    vi.advanceTimersByTime(15 * 60 * 1000 + 1);
    expect(checkRateLimit("ip").allowed).toBe(true);
    vi.useRealTimers();
  });
});
