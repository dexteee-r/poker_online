import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { getPlayerSummary } from "@/lib/ledger";

export async function GET() {
  const session = await getSession();
  const summary = session && (await getPlayerSummary(prisma, session.sub));
  if (!summary) {
    return NextResponse.json({ success: false, error: "Non authentifié." }, { status: 401 });
  }
  return NextResponse.json({ success: true, data: summary });
}
