import "dotenv/config";
import { generatePassword, hashPassword } from "../src/lib/auth/password";
import { prisma } from "../src/lib/db";

// Usage : npm run set-password -- joueur@exemple.com
async function main() {
  const email = process.argv[2];
  if (!email) throw new Error("Usage : npm run set-password -- <email>");

  const password = generatePassword();
  const { count } = await prisma.user.updateMany({
    where: { email },
    data: { passwordHash: await hashPassword(password) },
  });
  if (count === 0) throw new Error(`Aucun compte avec l'email ${email}`);
  console.log(`Nouveau mot de passe de ${email} : ${password}`);
  console.log("Note-le maintenant, il ne sera plus affiché.");
}

main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
