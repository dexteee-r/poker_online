import { NextResponse } from "next/server";
import { deleteSession, getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export async function GET() {
  const session = await getSession();
  const user =
    session &&
    (await prisma.user.findUnique({
      where: { id: session.sub },
      select: { id: true, email: true, name: true, role: true, chips: true },
    }));

  if (!user) {
    await deleteSession(); // session périmée : sinon /login et /profile se renvoient sans fin
    return NextResponse.json({ success: false, error: "Non authentifié." }, { status: 401 });
  }
  return NextResponse.json({ success: true, data: user });
}
