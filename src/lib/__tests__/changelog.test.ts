import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { CHANGELOG, CURRENT_VERSION } from "../changelog";

const parse = (v: string) => v.split(".").map(Number);
const newer = (a: string, b: string) => {
  const [x, y] = [parse(a), parse(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
};

describe("journal des versions", () => {
  it("la version affichée est celle de package.json", () => {
    const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
    expect(CURRENT_VERSION).toBe(pkg.version);
  });

  it("les versions sont bien formées, de la plus récente à la plus ancienne", () => {
    for (const release of CHANGELOG) {
      expect(release.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(release.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(release.changes.length).toBeGreaterThan(0);
    }
    for (let i = 1; i < CHANGELOG.length; i++) {
      expect(newer(CHANGELOG[i - 1].version, CHANGELOG[i].version)).toBe(true);
      expect(CHANGELOG[i - 1].date >= CHANGELOG[i].date).toBe(true);
    }
  });
});
