import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { registerPlayer, type RegistrationRefusal } from "@/lib/auth/registration";
import { createSession } from "@/lib/auth/session";
import { checkRateLimit, getRequestIp } from "@/lib/auth/rate-limit";

const REFUSALS: Record<RegistrationRefusal, { error: string; status: number }> = {
  invalid_invite: { error: "Token d'invitation invalide ou expiré.", status: 400 },
  email_taken: { error: "Cet email est déjà utilisé.", status: 409 },
};

export async function POST(request: Request) {
  const { allowed } = checkRateLimit(`register:${getRequestIp(request)}`);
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
  if (![email, password, confirmPassword, inviteToken].every((v) => typeof v === "string" && v !== "")) {
    return NextResponse.json(
      { success: false, error: "Tous les champs sont requis." },
      { status: 400 }
    );
  }
  if (name != null && typeof name !== "string") {
    return NextResponse.json({ success: false, error: "Nom invalide." }, { status: 400 });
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

  const registration = await registerPlayer(prisma, { email, password, inviteToken, name });
  if ("refusal" in registration) {
    const { error, status } = REFUSALS[registration.refusal];
    return NextResponse.json({ success: false, error }, { status });
  }
  const { user } = registration;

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
