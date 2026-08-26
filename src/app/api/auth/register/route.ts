import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { checkRateLimit } from "@/lib/auth/rate-limit";

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for") || "unknown";
  const { allowed } = checkRateLimit(`register:${ip}`);
  if (!allowed) {
    return NextResponse.json(
      { success: false, error: "Trop de tentatives. Réessayez plus tard." },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  if (!body) {
    return NextResponse.json(
      { success: false, error: "Corps de requête invalide." },
      { status: 400 }
    );
  }

  const { email, password, confirmPassword, inviteToken, name } = body;

  // Validation
  if (!email || !password || !confirmPassword || !inviteToken) {
    return NextResponse.json(
      { success: false, error: "Tous les champs sont requis." },
      { status: 400 }
    );
  }

  if (password !== confirmPassword) {
    return NextResponse.json(
      { success: false, error: "Les mots de passe ne correspondent pas." },
      { status: 400 }
    );
  }

  if (password.length < 6) {
    return NextResponse.json(
      { success: false, error: "Le mot de passe doit faire au moins 6 caractères." },
      { status: 400 }
    );
  }

  // Check invite token
  const invite = await prisma.inviteToken.findUnique({
    where: { token: inviteToken.toUpperCase() },
  });

  if (!invite || invite.usedAt || invite.expiresAt < new Date()) {
    return NextResponse.json(
      { success: false, error: "Token d'invitation invalide ou expiré." },
      { status: 400 }
    );
  }

  // Check email uniqueness
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json(
      { success: false, error: "Cet email est déjà utilisé." },
      { status: 409 }
    );
  }

  // Create user + mark token as used
  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      name: name || email.split("@")[0],
      role: "player",
    },
  });

  await prisma.inviteToken.update({
    where: { id: invite.id },
    data: { usedAt: new Date() },
  });

  // Auto-login
  await createSession({
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  });

  return NextResponse.json({
    success: true,
    data: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      chips: user.chips,
    },
  });
}
