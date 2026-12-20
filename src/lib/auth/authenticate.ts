import { createHash } from "node:crypto";
import type { PrismaClient, User } from "../../../generated/prisma/client";
import { signToken, verifyToken } from "./jwt";

export interface SessionUser {
  sub: string;
  email: string;
  name: string;
  role: string;
}

/** Change avec le mot de passe, sans rien révéler de lui. */
function passwordFingerprint(passwordHash: string): string {
  return createHash("sha256").update(passwordHash).digest("base64url").slice(0, 16);
}

export function issueToken(user: Pick<User, "id" | "email" | "name" | "role" | "passwordHash">): Promise<string> {
  const { id, email, name, role, passwordHash } = user;
  return signToken({ sub: id, email, name, role, pwd: passwordFingerprint(passwordHash) });
}

/**
 * Joueur à qui appartient ce jeton, relu en base : un jeton vit 7 jours, mais un compte supprimé,
 * un rôle retiré ou un mot de passe changé doivent compter tout de suite.
 */
export async function authenticate(db: PrismaClient, token: string): Promise<SessionUser | null> {
  const payload = await verifyToken(token);
  if (!payload) return null;

  const user = await db.user.findUnique({ where: { id: payload.sub } });
  if (!user || payload.pwd !== passwordFingerprint(user.passwordHash)) return null;
  return { sub: user.id, email: user.email, name: user.name, role: user.role };
}
