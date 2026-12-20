import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { checkRateLimit, getRequestIp, refundAttempt } from "@/lib/auth/rate-limit";

// Plus haut que la limite par adresse : sert contre des essais répartis sur plusieurs adresses.
const MAX_ATTEMPTS_PER_ACCOUNT = 30;

const tooManyAttempts = () =>
  NextResponse.json({ success: false, error: "Trop de tentatives. Réessayez dans 15 minutes." }, { status: 429 });

export async function POST(request: Request) {
  const ipKey = `login:ip:${getRequestIp(request)}`;
  if (!checkRateLimit(ipKey).allowed) return tooManyAttempts();

  const body = await request.json().catch(() => null);
  if (!body) {
    return NextResponse.json(
      { success: false, error: "Corps de requête invalide." },
      { status: 400 }
    );
  }

  const { email, password } = body;

  if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
    return NextResponse.json(
      { success: false, error: "Email et mot de passe requis." },
      { status: 400 }
    );
  }

  const accountKey = `login:account:${email.slice(0, 200).toLowerCase()}`;
  if (!checkRateLimit(accountKey, MAX_ATTEMPTS_PER_ACCOUNT).allowed) return tooManyAttempts();

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return NextResponse.json(
      { success: false, error: "Email ou mot de passe incorrect." },
      { status: 401 }
    );
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    return NextResponse.json(
      { success: false, error: "Email ou mot de passe incorrect." },
      { status: 401 }
    );
  }

  refundAttempt(ipKey);
  refundAttempt(accountKey);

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
