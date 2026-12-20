import type { Card, Suit } from "@/lib/types/game";

export const SUIT_SYMBOLS: Record<Suit, string> = {
  hearts: "♥",
  diamonds: "♦",
  clubs: "♣",
  spades: "♠",
};

/** Petite carte à glisser dans un texte ou une liste. */
export function MiniCard({ card, dimmed = false }: { card: Card; dimmed?: boolean }) {
  const isRed = card.suit === "hearts" || card.suit === "diamonds";
  return (
    <span
      className={`inline-flex h-7 min-w-9 items-center justify-center rounded bg-white px-1 text-sm font-bold ${
        isRed ? "text-rose-600" : "text-zinc-900"
      } ${dimmed ? "opacity-35" : ""}`}
    >
      {card.rank}
      {SUIT_SYMBOLS[card.suit]}
    </span>
  );
}
