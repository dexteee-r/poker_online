import type { PrismaClient } from "../generated/prisma/client";
import { verifyPassword } from "../src/lib/auth/password";
import { getJwtSecret } from "../src/lib/auth/secret";

/** Mot de passe de l'ancien seed, public car écrit dans le dépôt. */
const OLD_SEED_PASSWORD = "admin123";

/** BUG-15 : refuse de démarrer en production avec des secrets connus de tous. */
export async function assertSafeForProduction(db: PrismaClient): Promise<void> {
  getJwtSecret();

  const admins = await db.user.findMany({ where: { role: "admin" }, select: { email: true, passwordHash: true } });
  for (const { email, passwordHash } of admins) {
    if (await verifyPassword(OLD_SEED_PASSWORD, passwordHash)) {
      throw new Error(`Le compte ${email} a encore le mot de passe par défaut. Lance : npm run set-password -- ${email}`);
    }
  }
}
