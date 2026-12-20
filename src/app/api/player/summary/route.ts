import { NextResponse } from "next/server";
import { deleteSession, getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { getPlayerSummary } from "@/lib/ledger";

export async function GET() {
  const session = await getSession();
  const summary = session && (await getPlayerSummary(prisma, session.sub));
  if (!summary) {
    if (session) await deleteSession(); // compte disparu : sinon /login et /profile se renvoient sans fin
    return NextResponse.json({ success: false, error: "Non authentifié." }, { status: 401 });
  }
  return NextResponse.json({ success: true, data: summary });
}
