import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { getPlayerSummary, rechargePlayer, type RechargeRefusal } from "@/lib/ledger";

const REFUSALS: Record<RechargeRefusal, string> = {
  in_game: "Ta partie n'est pas terminée.",
  enough_chips: "Ton solde suffit déjà pour jouer.",
};

export async function POST() {
  const session = await getSession();
  if (!session || !(await getPlayerSummary(prisma, session.sub))) {
    return NextResponse.json({ success: false, error: "Non authentifié." }, { status: 401 });
  }

  const refusal = await rechargePlayer(prisma, session.sub);
  const data = await getPlayerSummary(prisma, session.sub);
  return refusal
    ? NextResponse.json({ success: false, error: REFUSALS[refusal], data }, { status: 409 })
    : NextResponse.json({ success: true, data });
}
