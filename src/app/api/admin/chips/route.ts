import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { readJson } from "@/lib/read-json";
import { adjustChips, MAX_ADJUSTMENT, type AdjustmentRefusal } from "@/lib/ledger";

const REFUSALS: Record<AdjustmentRefusal, { error: string; status: number }> = {
  not_found: { error: "Aucun joueur avec cet email ou ce nom.", status: 404 },
  ambiguous: { error: "Plusieurs joueurs portent ce nom : utilise l'email.", status: 409 },
  balance_too_low: { error: "Le solde du joueur est trop bas pour ce retrait.", status: 409 },
  balance_too_high: { error: "Le solde du joueur deviendrait trop grand.", status: 409 },
};

const refuse = (error: string, status: number) => NextResponse.json({ success: false, error }, { status });

/** Ajoute (`amount` positif) ou retire (`amount` négatif) des jetons au solde d'un joueur. */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "admin") return refuse("Accès refusé.", 403);

  const body = await readJson(request);
  const target = typeof body?.target === "string" ? body.target.trim() : "";
  const amount = body?.amount;
  if (!target) return refuse("Indique l'email ou le nom du joueur.", 400);
  if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount === 0 || Math.abs(amount) > MAX_ADJUSTMENT) {
    return refuse(`Le montant doit être un nombre entier entre 1 et ${MAX_ADJUSTMENT}.`, 400);
  }

  const adjustment = await adjustChips(prisma, target, amount);
  if ("refusal" in adjustment) {
    const { error, status } = REFUSALS[adjustment.refusal];
    return refuse(error, status);
  }
  return NextResponse.json({ success: true, data: adjustment });
}
