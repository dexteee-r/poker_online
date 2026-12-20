import type { PrismaClient } from "../../../generated/prisma/client";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+$/;
const MAX_EMAIL_LENGTH = 254;

/**
 * Remplace l'email de connexion d'un compte. Les sessions ouvertes restent valables :
 * elles suivent l'identifiant du compte et son mot de passe, pas son email.
 */
export async function changeEmail(db: PrismaClient, from: string, to: string): Promise<void> {
  const next = to.trim();
  if (next.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(next)) {
    throw new Error(`Email invalide : ${to}`);
  }
  if (await db.user.findUnique({ where: { email: next } })) {
    throw new Error(`Un compte utilise déjà l'email ${next}`);
  }
  const { count } = await db.user.updateMany({ where: { email: from }, data: { email: next } });
  if (count === 0) throw new Error(`Aucun compte avec l'email ${from}`);
}
