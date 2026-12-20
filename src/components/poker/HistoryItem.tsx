import type { HandEvent } from "@/lib/types/game";
import { MiniCard } from "./MiniCard";

const STREETS: Record<string, string> = { flop: "Flop", turn: "Turn", river: "River" };

const COLORS: Record<Exclude<HandEvent["type"], "street">, string> = {
  blind: "text-zinc-400",
  fold: "text-zinc-500",
  check: "text-zinc-300",
  leave: "text-zinc-500",
  call: "text-blue-300",
  raise: "text-emerald-400",
  win: "text-amber-300",
};

function describe(event: Exclude<HandEvent, { type: "street" }>): string {
  switch (event.type) {
    case "blind": return `blind $${event.amount}`;
    case "fold": return "se couche";
    case "check": return "check";
    case "leave": return "quitte la table";
    case "call": return `suit $${event.amount.toLocaleString()}${event.allIn ? ", tapis" : ""}`;
    case "raise": return `${event.allIn ? "tapis" : "monte"} à $${event.amount.toLocaleString()}`;
    case "win": return `gagne $${event.amount.toLocaleString()}`;
  }
}

/** Une ligne de l'historique : l'action d'un joueur, ou de nouvelles cartes communes. */
export function HistoryItem({ event, playerName }: { event: HandEvent; playerName: (id: string) => string }) {
  if (event.type === "street") {
    return (
      <li className="mt-2 flex items-center gap-1.5 border-t border-white/5 pb-1 pt-3 text-xs font-bold text-zinc-400">
        <span className="mr-1">{STREETS[event.phase]}</span>
        {event.cards.map((card) => <MiniCard key={card.rank + card.suit} card={card} />)}
      </li>
    );
  }
  return (
    <li className="flex justify-between gap-3 py-1 text-sm">
      <span className="truncate text-zinc-300">{playerName(event.playerId)}</span>
      <span className={`flex-shrink-0 ${COLORS[event.type]}`}>{describe(event)}</span>
    </li>
  );
}
