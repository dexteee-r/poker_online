import { User } from "lucide-react";
import { PlayingCard } from "./PlayingCard";

export type SeatPosition = "bottom" | "left" | "top-left" | "top" | "top-right" | "right";

interface PlayerSeatProps {
  position: SeatPosition;
  stack: number;
  name: string;
  isUser?: boolean;
  active?: boolean;
  isOut?: boolean; // couché ou éliminé
  handLabel?: string; // main montrée à l'abattage
  amountWon?: number;
  cards?: { suit: string; rank: string; dimmed?: boolean }[];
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

export function PlayerSeat({ position, stack, name, isUser = false, active = false, isOut = false, handLabel, amountWon, cards }: PlayerSeatProps) {
  return (
    <div className={`absolute flex flex-col items-center ${positionClasses[position]} z-20 ${isOut ? "opacity-40" : ""}`}>
      {/* Hole Cards */}
      <div className={`flex -space-x-3 md:-space-x-4 mb-2 transition-transform duration-300 z-10 ${active ? "-translate-y-2 scale-110" : ""}`}>
        {cards ? (
          cards.map((card, i) => (
            <div key={i} className={`transform ${i === 1 ? "rotate-6" : "-rotate-6"}`}>
              <PlayingCard suit={card.suit} rank={card.rank} dimmed={card.dimmed} size="small" />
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
      <div className={`
        relative px-3 md:px-4 py-2 rounded-2xl backdrop-blur-xl border transition-all duration-300 min-w-[92px] md:min-w-[100px] text-center
        ${active || amountWon ? "bg-emerald-950/80 border-emerald-500/50 shadow-[0_0_30px_rgba(16,185,129,0.2)]" : "bg-zinc-900/60 border-white/5"}
        ${isUser ? "scale-110 -translate-y-2" : ""}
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
        {handLabel && (
          <div className={`text-xs mt-0.5 whitespace-nowrap ${amountWon ? "text-white font-bold" : "text-zinc-400"}`}>{handLabel}</div>
        )}

        {/* Timer progress bar */}
        {active && (
          <div className="absolute -bottom-px left-4 right-4 h-[2px] bg-emerald-500/20 overflow-hidden rounded-full">
            <div className="h-full bg-emerald-400 shadow-[0_0_10px_#34d399] animate-shrink" />
          </div>
        )}
      </div>
    </div>
  );
}
