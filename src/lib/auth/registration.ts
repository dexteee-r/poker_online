import { Prisma, type PrismaClient, type User } from "../../../generated/prisma/client";
import { hashPassword } from "./password";

export interface NewAccount {
  email: string;
  password: string;
  inviteToken: string;
  name?: string;
}

export type RegistrationRefusal = "invalid_invite" | "email_taken";

/**
 * Consomme l'invitation et crée le compte dans une même transaction : si la création échoue,
 * l'invitation reste utilisable.
 */
export async function registerPlayer(
  db: PrismaClient,
  { email, password, inviteToken, name }: NewAccount
): Promise<{ user: User } | { refusal: RegistrationRefusal }> {
  const passwordHash = await hashPassword(password); // lent : à faire avant d'ouvrir la transaction
  try {
    return await db.$transaction(async (tx) => {
      // La condition est dans l'écriture : deux demandes simultanées ne consomment l'invitation qu'une fois.
      const now = new Date();
      const claimed = await tx.inviteToken.updateMany({
        where: { token: inviteToken.toUpperCase(), usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (claimed.count === 0) return { refusal: "invalid_invite" as const };

      const user = await tx.user.create({
        data: { email, passwordHash, name: name || email.split("@")[0].slice(0, 30), role: "player" },
      });
      return { user };
    });
  } catch (error) {
    // P2002 : valeur déjà prise. L'email est le seul champ unique choisi par le joueur.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { refusal: "email_taken" };
    }
    throw error;
  }
}
