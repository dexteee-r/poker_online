"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Coins, RotateCcw, Trophy } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { BUY_IN } from "@/lib/poker/constants";
import type { PlayerSummary } from "@/lib/types/api";
import type { GameOutcome } from "@/lib/types/game";

interface GameOverPanelProps {
  outcome: GameOutcome;
  userId: string;
  onPlayAgain: () => void;
}

const signed = (n: number) => `${n > 0 ? "+" : ""}${n.toLocaleString("fr-FR")}`;

/** Bilan de fin de partie (RESULT-1 / RESULT-4), et passage par la recharge si besoin. */
export function GameOverPanel({ outcome, userId, onPlayAgain }: GameOverPanelProps) {
  const [summary, setSummary] = useState<PlayerSummary | null>(null);

  useEffect(() => {
    fetch("/api/player/summary")
      .then((res) => res.json())
      .then((body) => body.success && setSummary(body.data))
      .catch(() => {}); // le bilan de la partie reste affiché sans le solde
  }, []);

  const won = outcome.winnerId === userId;
  const winner = outcome.results.find((r) => r.playerId === outcome.winnerId);
  const ranking = [...outcome.results].sort(
    (a, b) => Number(b.result === "win") - Number(a.result === "win") || b.finalChips - a.finalChips
  );
  const mustRecharge = summary !== null && summary.chips < summary.buyIn;
  const primary =
    "flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold text-white transition-colors";

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 font-sans flex items-center justify-center p-6">
      <GlassCard className="w-full max-w-md">
        <h1 className="flex items-center gap-3 text-2xl font-black text-white">
          <Trophy size={24} className={won ? "text-amber-400" : "text-zinc-600"} />
          {won ? "Tu as gagné la partie" : `${winner?.name ?? "Personne"} gagne la partie`}
        </h1>

        <ol className="my-6 flex flex-col gap-2">
          {ranking.map((r) => {
            const net = r.finalChips - BUY_IN;
            return (
              <li key={r.playerId} className="flex items-center justify-between gap-3 rounded-xl bg-zinc-950/60 border border-white/5 px-4 py-3 text-sm">
                <span className="truncate">{r.name}{r.playerId === userId && " (toi)"}</span>
                <span className={`font-mono ${net > 0 ? "text-emerald-400" : net < 0 ? "text-rose-400" : "text-zinc-400"}`}>
                  {signed(net)}
                </span>
              </li>
            );
          })}
        </ol>

        {summary && (
          <p className="text-sm text-zinc-400 mb-4">
            Ton solde : <span className="font-mono text-white">{summary.chips.toLocaleString("fr-FR")}</span> jetons.
            {mustRecharge && " Il te faut une recharge pour rejouer."}
          </p>
        )}

        <div className="relative flex gap-3">
          {mustRecharge ? (
            <Link href="/recharge" className={`${primary} bg-amber-600 hover:bg-amber-500`}>
              <Coins size={16} /> Recharger ma mise
            </Link>
          ) : (
            <button onClick={onPlayAgain} className={`${primary} bg-emerald-600 hover:bg-emerald-500`}>
              <RotateCcw size={16} /> Rejouer
            </button>
          )}
          <Link
            href="/lobby"
            className="flex items-center justify-center px-5 py-3 rounded-xl border border-white/10 text-sm text-zinc-300 hover:text-white hover:bg-white/5 transition-colors"
          >
            Lobby
          </Link>
        </div>
      </GlassCard>
    </main>
  );
}
