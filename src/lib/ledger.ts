import type { PrismaClient } from "../../generated/prisma/client";
import { BUY_IN, RECHARGE_AMOUNT } from "./poker/constants";
import type { PlayerSummary } from "./types/api";
import type { GameOutcome } from "./types/game";

/**
 * Tous les mouvements entre le solde d'un joueur et les tables passent par ce fichier.
 * Chaque opération est une transaction : soit tout est enregistré, soit rien.
 */

/**
 * Prélève la mise des joueurs et ouvre la partie. Les joueurs au solde insuffisant ne sont
 * pas dans `paidIds`. Rend null, sans rien prélever, si moins de 2 joueurs peuvent payer.
 */
export async function openGame(
  db: PrismaClient,
  tableName: string,
  playerIds: string[],
  buyIn = BUY_IN
): Promise<{ gameId: string; paidIds: string[] } | null> {
  return db.$transaction(async (tx) => {
    const solvent = await tx.user.findMany({
      where: { id: { in: playerIds }, chips: { gte: buyIn } },
      select: { id: true },
    });
    const paidIds = solvent.map((u) => u.id);
    if (paidIds.length < 2) return null;

    const charged = await tx.user.updateMany({
      where: { id: { in: paidIds }, chips: { gte: buyIn } },
      data: { chips: { decrement: buyIn } },
    });
    if (charged.count !== paidIds.length) throw new Error("Solde modifié pendant le lancement");

    const game = await tx.game.create({
      data: { tableName, buyIn, players: { create: paidIds.map((userId) => ({ userId })) } },
    });
    return { gameId: game.id, paidIds };
  });
}

/** Rend son tapis à chaque joueur et enregistre victoire ou défaite. Sans effet si déjà réglée. */
export async function settleGame(db: PrismaClient, outcome: GameOutcome): Promise<void> {
  await db.$transaction(async (tx) => {
    const closed = await tx.game.updateMany({
      where: { id: outcome.gameId, status: "playing" },
      data: { status: "finished", endedAt: new Date() },
    });
    if (closed.count === 0) return;

    for (const { playerId, finalChips, result } of outcome.results) {
      await tx.gamePlayer.update({
        where: { gameId_userId: { gameId: outcome.gameId, userId: playerId } },
        data: { finalChips, result },
      });
      await tx.user.update({ where: { id: playerId }, data: { chips: { increment: finalChips } } });
    }
  });
}

/** Annule une partie qui n'ira pas au bout et rembourse les mises. Ne compte pas dans les stats. */
export async function cancelGame(db: PrismaClient, gameId: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const cancelled = await tx.game.updateMany({
      where: { id: gameId, status: "playing" },
      data: { status: "cancelled", endedAt: new Date() },
    });
    if (cancelled.count === 0) return;

    const game = await tx.game.findUniqueOrThrow({ where: { id: gameId }, include: { players: true } });
    await tx.user.updateMany({
      where: { id: { in: game.players.map((p) => p.userId) } },
      data: { chips: { increment: game.buyIn } },
    });
  });
}

/**
 * Les tables vivent en mémoire : au démarrage du serveur, une partie encore "playing" a été
 * coupée par un arrêt. On rembourse. (Suppose un seul serveur de jeu par base.)
 */
export async function cancelInterruptedGames(db: PrismaClient): Promise<number> {
  const games = await db.game.findMany({ where: { status: "playing" }, select: { id: true } });
  for (const { id } of games) await cancelGame(db, id);
  return games.length;
}

function isInGame(db: PrismaClient, userId: string): Promise<boolean> {
  return db.gamePlayer.count({ where: { userId, game: { status: "playing" } } }).then((n) => n > 0);
}

export async function getPlayerSummary(db: PrismaClient, userId: string): Promise<PlayerSummary | null> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { chips: true } });
  if (!user) return null;

  const [wins, losses, recharges, inGame] = await Promise.all([
    db.gamePlayer.count({ where: { userId, result: "win" } }),
    db.gamePlayer.count({ where: { userId, result: "loss" } }),
    db.recharge.count({ where: { userId } }),
    isInGame(db, userId),
  ]);
  return {
    chips: user.chips,
    wins,
    losses,
    recharges,
    inGame,
    buyIn: BUY_IN,
    rechargeAmount: RECHARGE_AMOUNT,
    canRecharge: user.chips < BUY_IN && !inGame,
  };
}

export type RechargeRefusal = "in_game" | "enough_chips";

/** Recharge un joueur qui ne peut plus payer une mise, une fois sa partie terminée. */
export async function rechargePlayer(db: PrismaClient, userId: string): Promise<RechargeRefusal | null> {
  return db.$transaction(async (tx) => {
    const playing = await tx.gamePlayer.count({ where: { userId, game: { status: "playing" } } });
    if (playing > 0) return "in_game";

    // La condition sur le solde est dans l'écriture : un double clic ne recharge qu'une fois.
    const credited = await tx.user.updateMany({
      where: { id: userId, chips: { lt: BUY_IN } },
      data: { chips: { increment: RECHARGE_AMOUNT } },
    });
    if (credited.count === 0) return "enough_chips";

    await tx.recharge.create({ data: { userId, amount: RECHARGE_AMOUNT } });
    return null;
  });
}

export const MAX_ADJUSTMENT = 1_000_000;
const MAX_BALANCE = 1_000_000_000; // la colonne est un entier 32 bits

export type AdjustmentRefusal = "not_found" | "ambiguous" | "balance_too_low" | "balance_too_high";

/** Ajoute ou retire des jetons à un joueur, désigné par son email ou par son nom s'il est le seul à le porter. */
export async function adjustChips(
  db: PrismaClient,
  target: string,
  amount: number
): Promise<{ name: string; chips: number } | { refusal: AdjustmentRefusal }> {
  return db.$transaction(async (tx) => {
    const matches = await tx.user.findMany({ where: { OR: [{ email: target }, { name: target }] } });
    const player = matches.find((u) => u.email === target) ?? matches[0];
    if (!player) return { refusal: "not_found" as const };
    if (matches.length > 1 && player.email !== target) return { refusal: "ambiguous" as const };

    const updated = await tx.user.updateMany({
      where: { id: player.id, chips: { gte: -amount, lte: MAX_BALANCE - amount } },
      data: { chips: { increment: amount } },
    });
    if (updated.count === 0) {
      return { refusal: amount < 0 ? ("balance_too_low" as const) : ("balance_too_high" as const) };
    }
    return tx.user.findUniqueOrThrow({ where: { id: player.id }, select: { name: true, chips: true } });
  });
}
