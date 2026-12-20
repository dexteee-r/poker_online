"use client";

import { useEffect, useRef } from "react";
import type { HandEvent, Player } from "@/lib/types/game";
import { HistoryItem } from "./HistoryItem";

/** TABLE-8 : ce qui s'est passé depuis le début de la main, la dernière action en bas. */
export function HandHistory({ events, players }: { events: HandEvent[]; players: Player[] }) {
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [events.length]);

  if (events.length === 0) return <p className="text-sm text-zinc-500">La main n&apos;a pas commencé.</p>;

  const playerName = (id: string) => players.find((p) => p.id === id)?.name ?? "?";
  return (
    <ol ref={listRef} className="custom-scrollbar h-full max-h-[60dvh] overflow-y-auto pr-2 lg:max-h-none">
      {/* L'historique ne fait que s'allonger : la position identifie la ligne. */}
      {events.map((event, i) => <HistoryItem key={i} event={event} playerName={playerName} />)}
    </ol>
  );
}
