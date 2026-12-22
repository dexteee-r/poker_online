import { NextResponse } from "next/server";
import { MAX_NAME_LENGTH, renamePlayer, type RenameRefusal } from "@/lib/auth/rename";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { readJson } from "@/lib/read-json";

const REFUSALS: Record<RenameRefusal, { error: string; status: number }> = {
  invalid: {
    error: `Le pseudo fait de 2 à ${MAX_NAME_LENGTH} caractères : lettres, chiffres, espaces et - _ . '`,
    status: 400,
  },
  taken: { error: "Ce pseudo est déjà pris.", status: 409 },
  not_found: { error: "Non authentifié.", status: 401 },
};

/** Change le pseudo du joueur connecté. Il s'affiche partout dès sa prochaine table. */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ success: false, error: "Non authentifié." }, { status: 401 });

  const body = await readJson(request);
  const result = await renamePlayer(prisma, session.sub, body?.name);
  if ("refusal" in result) {
    const { error, status } = REFUSALS[result.refusal];
    return NextResponse.json({ success: false, error }, { status });
  }
  return NextResponse.json({ success: true, data: result });
}
