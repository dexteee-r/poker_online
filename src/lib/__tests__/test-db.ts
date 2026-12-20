import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import Database from "better-sqlite3";
import { PrismaClient } from "../../../generated/prisma/client";

/** Vraie base SQLite temporaire, construite avec les vraies migrations. */
export function createTestDb(): { db: PrismaClient; cleanup: () => Promise<void> } {
  const dir = mkdtempSync(path.join(tmpdir(), "poker-test-"));
  const file = path.join(dir, "test.db");

  const raw = new Database(file);
  const migrations = path.resolve("prisma/migrations");
  for (const name of readdirSync(migrations).sort()) {
    if (!name.endsWith(".toml")) raw.exec(readFileSync(path.join(migrations, name, "migration.sql"), "utf8"));
  }
  raw.close();

  const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: `file:${file.replace(/\\/g, "/")}` }) });
  return {
    db,
    cleanup: async () => {
      await db.$disconnect();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
