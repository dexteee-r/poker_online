import { LogOut, Play, User } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { SoundControls } from "@/components/fx/SoundControls";
import type { GameState } from "@/lib/types/game";

interface WaitingRoomProps {
  gameState: GameState;
  userId: string;
  error: string | null;
  onStart: () => void;
  onLeave: () => void;
}

/** Salle d'attente : les joueurs s'installent, le créateur de la table lance la partie. */
export function WaitingRoom({ gameState, userId, error, onStart, onLeave }: WaitingRoomProps) {
  const { players, hostId, stage, settings } = gameState;
  const host = players.find((p) => p.id === hostId);
  const isHost = hostId === userId;
  const enoughPlayers = players.length >= 2;

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 font-sans flex items-center justify-center p-6">
      <GlassCard className="w-full max-w-md !overflow-visible">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-xl font-black text-white break-words">{gameState.id}</h1>
          <SoundControls buttonClassName="flex items-center gap-2 p-2.5 bg-zinc-900/80 border border-white/5 rounded-full text-xs font-bold text-zinc-400 hover:text-white hover:bg-zinc-800 transition-all" />
        </div>
        <p className="text-sm text-zinc-400 mt-1">
          Mise de {settings.buyIn.toLocaleString("fr-FR")} jetons, prélevée au lancement. Personne ne peut entrer ensuite.
        </p>
        <p className="text-sm text-zinc-400 mt-1">
          Blinds {settings.smallBlind}/{settings.bigBlind}, {settings.turnSeconds} secondes par tour.
        </p>

        <p className="mt-6 text-sm text-zinc-400">Places prises : {players.length} sur {settings.maxPlayers}</p>
        <ul className="mt-2 mb-6 flex flex-col gap-2">
          {players.map((p) => (
            <li key={p.id} className="flex items-center gap-3 rounded-xl bg-zinc-950/60 border border-white/5 px-4 py-3 text-sm">
              <User size={16} className="text-zinc-500 flex-shrink-0" />
              <span className="truncate">{p.name}{p.id === userId && " (toi)"}</span>
              {p.id === hostId && <span className="ml-auto text-xs text-amber-400">Créateur</span>}
            </li>
          ))}
        </ul>

        <p role="status" className="text-sm text-zinc-400 mb-4">
          {stage === "starting"
            ? "Lancement de la partie..."
            : !enoughPlayers
              ? "En attente d'un deuxième joueur."
              : isHost
                ? "Lance la partie quand tout le monde est là."
                : `${host?.name ?? "Le créateur"} va lancer la partie.`}
        </p>
        {error && <p role="alert" className="text-sm text-rose-400 mb-4">{error}</p>}

        <div className="relative flex gap-3">
          {isHost && (
            <button
              onClick={onStart}
              disabled={!enoughPlayers}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:pointer-events-none text-sm font-bold text-white transition-colors"
            >
              <Play size={16} /> Lancer la partie
            </button>
          )}
          <button
            onClick={onLeave}
            className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-white/10 text-sm text-zinc-300 hover:text-white hover:bg-white/5 transition-colors"
          >
            <LogOut size={16} /> Quitter
          </button>
        </div>
      </GlassCard>
    </main>
  );
}
