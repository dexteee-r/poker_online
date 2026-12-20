import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { generateInviteCode } from "@/lib/auth/invite";

const INVITE_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000; // 7 jours
const PUBLIC_FIELDS = { token: true, expiresAt: true } as const;

async function refuseUnlessAdmin() {
  const session = await getSession();
  if (session?.role === "admin") return null;
  return NextResponse.json({ success: false, error: "Accès refusé." }, { status: 403 });
}

/** Codes encore utilisables, du plus récent au plus ancien. */
export async function GET() {
  const refusal = await refuseUnlessAdmin();
  if (refusal) return refusal;

  const data = await prisma.inviteToken.findMany({
    where: { usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
    select: PUBLIC_FIELDS,
  });
  return NextResponse.json({ success: true, data });
}

export async function POST() {
  const refusal = await refuseUnlessAdmin();
  if (refusal) return refusal;

  const data = await prisma.inviteToken.create({
    data: { token: generateInviteCode(), expiresAt: new Date(Date.now() + INVITE_LIFETIME_MS) },
    select: PUBLIC_FIELDS,
  });
  return NextResponse.json({ success: true, data });
}
