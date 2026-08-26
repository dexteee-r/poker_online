import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { generateInviteCode } from "@/lib/auth/invite";

export async function POST() {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return NextResponse.json(
      { success: false, error: "Accès refusé." },
      { status: 403 }
    );
  }

  const token = generateInviteCode();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

  const invite = await prisma.inviteToken.create({
    data: { token, expiresAt },
  });

  return NextResponse.json({
    success: true,
    data: {
      token: invite.token,
      expiresAt: invite.expiresAt.toISOString(),
    },
  });
}
