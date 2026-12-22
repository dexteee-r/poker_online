import type { PrismaClient } from "../../../generated/prisma/client";

export const MAX_NAME_LENGTH = 30;
// Lettres de toutes les langues, chiffres, espace et - _ . ' : pas de caractères invisibles ni de symboles.
const NAME_PATTERN = new RegExp(`^[\\p{L}\\p{N} _.'-]{2,${MAX_NAME_LENGTH}}$`, "u");

export type RenameRefusal = "invalid" | "taken" | "not_found";

/** Pseudo nettoyé : espaces en trop retirés. */
export function normalizeName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

/**
 * Change le pseudo d'un joueur. Deux joueurs ne peuvent pas porter le même, majuscules comprises :
 * à table, on ne saurait plus qui est qui.
 */
export async function renamePlayer(db: PrismaClient, userId: string, raw: unknown): Promise<{ name: string } | { refusal: RenameRefusal }> {
  if (typeof raw !== "string") return { refusal: "invalid" };
  const name = normalizeName(raw);
  if (!NAME_PATTERN.test(name)) return { refusal: "invalid" };

  return db.$transaction(async (tx) => {
    // SQLite ne compare pas sans la casse avec Prisma : on compare ici. Il y a peu de joueurs.
    const others = await tx.user.findMany({ where: { id: { not: userId } }, select: { name: true } });
    const wanted = name.toLocaleLowerCase("fr");
    if (others.some((u) => u.name.toLocaleLowerCase("fr") === wanted)) return { refusal: "taken" as const };

    const { count } = await tx.user.updateMany({ where: { id: userId }, data: { name } });
    return count === 0 ? { refusal: "not_found" as const } : { name };
  });
}
