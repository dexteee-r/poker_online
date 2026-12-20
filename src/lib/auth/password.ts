import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";

const SALT_ROUNDS = 10;

/** Mot de passe aléatoire de 16 caractères (96 bits). */
export function generatePassword(): string {
  return randomBytes(12).toString("base64url");
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

let decoyHash: Promise<string> | undefined;

/** `hash` null : compte inconnu. La réponse est non, mais après le même calcul. */
export async function verifyPassword(password: string, hash: string | null): Promise<boolean> {
  if (hash === null) {
    decoyHash ??= hashPassword(generatePassword());
    await bcrypt.compare(password, await decoyHash);
    return false;
  }
  return bcrypt.compare(password, hash);
}
