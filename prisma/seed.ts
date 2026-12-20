import "dotenv/config";
import { generatePassword, hashPassword } from "../src/lib/auth/password";
import { prisma } from "../src/lib/db";

const MIN_PASSWORD_LENGTH = 12;

/** Crée le premier compte admin. Son mot de passe vient de ADMIN_PASSWORD, sinon il est tiré au hasard. */
async function main() {
  const email = process.env.ADMIN_EMAIL || "admin@poker.local";
  if (await prisma.user.findUnique({ where: { email } })) {
    console.log(`Le compte ${email} existe déjà, rien à faire.`);
    return;
  }

  const chosen = process.env.ADMIN_PASSWORD;
  if (chosen && chosen.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`ADMIN_PASSWORD doit faire au moins ${MIN_PASSWORD_LENGTH} caractères.`);
  }
  const password = chosen || generatePassword();

  await prisma.user.create({
    data: { email, passwordHash: await hashPassword(password), name: "Admin", role: "admin", chips: 99999 },
  });

  console.log(`Compte admin créé : ${email}`);
  if (!chosen) console.log(`Mot de passe : ${password} (note-le maintenant, il ne sera plus affiché)`);
}

main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
