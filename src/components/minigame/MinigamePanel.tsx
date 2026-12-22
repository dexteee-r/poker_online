"use client";

import { Coins, X } from "lucide-react";
import { SCORE_FOR_CAP } from "@/lib/minigame/rules";
import type { MinigameResult, RebuyOffer } from "@/lib/types/game";
import { RunnerGame } from "./RunnerGame";

const format = (n: number) => n.toLocaleString("fr-FR");

interface MinigamePanelProps {
  offer: RebuyOffer;
  result: MinigameResult | null;
  onStart: () => void;
  onEnd: (score: number) => void;
  onRebuy: () => void;
  onClose: () => void;
  error: string | null; // refus du serveur : la table, et ses messages, sont cachées derrière
}

/**
 * GAME-3 : plein écran par-dessus la table. Pendant le mini-jeu, le joueur ruiné ne voit pas
 * la partie ; il revient à table avec le rachat, ou en quittant le mini-jeu.
 */
export function MinigamePanel({ offer, result, onStart, onEnd, onRebuy, onClose, error }: MinigamePanelProps) {
  const chips = result?.chips ?? 0;
  const enough = chips >= offer.minimum;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="minigame-title"
      className="fixed inset-0 z-50 overflow-y-auto bg-zinc-950/95 backdrop-blur-sm"
    >
      <div className="mx-auto flex min-h-full w-full max-w-[860px] flex-col justify-center gap-5 px-4 py-8">
        <header className="flex items-start justify-between gap-4">
          <div>
            <h2 id="minigame-title" className="text-xl font-black text-white md:text-2xl">
              Reviens dans la partie
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              Saute les piles de jetons (Espace ou ↑), baisse-toi sous les cartes (↓). {format(SCORE_FOR_CAP)} points
              = {format(offer.cap)} jetons, le maximum. Il faut au moins {format(offer.minimum)} jetons pour revenir. Un
              seul rachat par partie ; si la partie se termine avant, les gains sont perdus.
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Quitter le mini-jeu"
            className="shrink-0 rounded-full border border-white/10 bg-zinc-900 p-2.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X size={16} />
          </button>
        </header>

        <RunnerGame onStart={onStart} onEnd={onEnd} />

        {error && (
          <p role="alert" className="text-center text-sm text-rose-400">
            {error}
          </p>
        )}

        <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-white/5 bg-zinc-900/60 p-4 sm:flex-row">
          <p className="text-sm text-zinc-300">
            {result ? (
              <>
                Meilleur score : <span className="font-mono font-bold text-white">{format(result.best)}</span>, soit{" "}
                <span className="font-bold text-amber-400">{format(chips)} jetons</span>
                {!enough && " : pas encore assez pour revenir."}
              </>
            ) : (
              "Joue une course : ton meilleur score compte."
            )}
          </p>
          <button
            onClick={onRebuy}
            disabled={!enough}
            className="flex items-center gap-2 rounded-full bg-amber-500 px-5 py-2.5 text-sm font-black text-zinc-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-30"
          >
            <Coins size={16} />
            Revenir avec {format(chips)} jetons
          </button>
        </div>
      </div>
    </div>
  );
}
