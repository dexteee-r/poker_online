import "dotenv/config";
import { changeEmail } from "../src/lib/auth/change-email";
import { prisma } from "../src/lib/db";

// Usage : npm run set-email -- ancien@exemple.com nouveau@exemple.com
async function main() {
  const [from, to] = process.argv.slice(2);
  if (!from || !to) throw new Error("Usage : npm run set-email -- <ancien email> <nouvel email>");

  await changeEmail(prisma, from, to);
  console.log(`Email changé : ${from} → ${to.trim()}`);
  console.log("Le mot de passe ne change pas. Mets aussi ADMIN_EMAIL à jour dans .env si c'est l'admin.");
}

main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
