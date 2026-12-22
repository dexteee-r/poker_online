import { User } from "lucide-react";
import { ChipStack } from "./ChipStack";
import { PlayingCard } from "./PlayingCard";
import { TurnTimer } from "./TurnTimer";

export type SeatPosition = "bottom" | "left" | "top-left" | "top" | "top-right" | "right";

interface PlayerSeatProps {
  playerId: string; // repère des jetons qui volent vers sa mise ou sa place
  position: SeatPosition;
  stack: number;
  name: string;
  isUser?: boolean;
  active?: boolean;
  turn?: { id: string; endsInMs: number; limitMs: number } | null; // temps restant, si c'est son tour
  isOut?: boolean; // couché ou éliminé
  handLabel?: string; // main montrée à l'abattage
  amountWon?: number;
  cards?: { suit: string; rank: string; dimmed?: boolean }[];
  bet?: number; // jetons misés pendant ce tour, posés devant lui
}

const positionClasses: Record<SeatPosition, string> = {
  bottom: "bottom-6 left-1/2 -translate-x-1/2",
  // Sur mobile, les cartes communes prennent la largeur : les côtés descendent près du joueur.
  left: "bottom-6 left-2 md:bottom-auto md:top-1/2 md:left-6 md:-translate-y-1/2",
  "top-left": "top-4 left-2 md:left-20",
  top: "top-4 left-1/2 -translate-x-1/2",
  "top-right": "top-4 right-2 md:right-20",
  right: "bottom-6 right-2 md:bottom-auto md:top-1/2 md:right-6 md:-translate-y-1/2",
};

export function PlayerSeat({ playerId, position, stack, name, isUser = false, active = false, turn, isOut = false, handLabel, amountWon, cards, bet = 0 }: PlayerSeatProps) {
  // La mise est posée du côté du centre de la table : sous les places du haut, au-dessus des autres.
  const betBelow = position.startsWith("top");
  // Toujours affichée, même vide : c'est de là que les jetons partent vers le pot.
  const betChips = (
    <div data-chip-anchor={`bet:${playerId}`} className={bet > 0 ? (betBelow ? "mt-2" : "mb-2") : ""}>
      <ChipStack amount={bet} label={`Mise de ${name}`} />
    </div>
  );
  return (
    <div className={`absolute flex flex-col items-center ${positionClasses[position]} z-20 ${isOut ? "opacity-40" : ""}`}>
      {!betBelow && betChips}
      {/* Hole Cards */}
      <div className={`flex -space-x-3 md:-space-x-4 mb-2 transition-transform duration-300 z-10 ${active ? "-translate-y-2 scale-110" : ""}`}>
        {cards ? (
          cards.map((card, i) => (
            <div key={i} className={`transform ${i === 1 ? "rotate-6" : "-rotate-6"}`}>
              <PlayingCard suit={card.suit} rank={card.rank} dimmed={card.dimmed} size="small" delay={i * 120} />
            </div>
          ))
        ) : (
          <>
            <div className="transform -rotate-6 opacity-30"><PlayingCard hidden size="small" /></div>
            <div className="transform rotate-6 opacity-30"><PlayingCard hidden size="small" /></div>
          </>
        )}
      </div>

      {/* Player Info Panel */}
      <div data-chip-anchor={`seat:${playerId}`} className={`
        relative px-3 md:px-4 py-2 rounded-2xl backdrop-blur-xl border transition-all duration-300 min-w-[92px] md:min-w-[100px] text-center
        ${active || amountWon ? "bg-emerald-950/80 border-emerald-500/50 shadow-[0_0_30px_rgba(16,185,129,0.2)]" : "bg-zinc-900/60 border-white/5"}
        ${isUser ? "scale-110 -translate-y-2" : ""}
        ${active && isUser ? "motion-safe:animate-fx-glow" : ""}
        ${amountWon ? "motion-safe:animate-fx-bump" : ""}
      `}>
        <div className="flex items-center justify-center gap-2 mb-1">
          {isUser && <User size={12} className="text-emerald-400" />}
          <span className={`truncate max-w-[84px] md:max-w-[120px] text-[10px] md:text-xs font-bold uppercase tracking-wider ${isUser ? "text-white" : "text-zinc-400"}`}>
            {name}
          </span>
        </div>
        <div className="font-mono text-sm text-emerald-400">
          ${stack.toLocaleString()}
        </div>
        <div className="whitespace-nowrap text-xs md:flex md:justify-center md:gap-1.5">
          {amountWon !== undefined && (
            <div className="font-mono font-bold text-amber-300">+${amountWon.toLocaleString()}</div>
          )}
          {handLabel && <div className={amountWon ? "font-bold text-white" : "text-zinc-400"}>{handLabel}</div>}
        </div>

        {active && turn && <TurnTimer key={turn.id} endsInMs={turn.endsInMs} limitMs={turn.limitMs} />}
      </div>
      {betBelow && betChips}
    </div>
  );
}
