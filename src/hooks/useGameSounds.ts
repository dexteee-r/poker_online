"use client";

import { useEffect, useRef } from "react";
import { newHandEvents, soundsForEvents, TICK_FROM_SECONDS, winningRank, winTier } from "@/lib/fx/game-events";
import { playSound } from "@/lib/fx/sound-player";
import { announceHand } from "@/lib/fx/voice-player";
import type { GameState, HandEvent, HandResult } from "@/lib/types/game";

/**
 * Sons de la partie : cartes, jetons, tapis, victoire, ton tour et tic-tac des dernières secondes.
 * `myTurnKey` change à chaque nouvelle décision du joueur, null quand ce n'est pas son tour.
 */
/** Délai entre le son de victoire et la voix qui annonce la combinaison. */
const ANNOUNCE_DELAY_MS = 700;

export function useGameSounds(gameState: GameState | null, handResult: HandResult | null, myTurnKey: string | null) {
  const previousHistory = useRef<HandEvent[] | null>(null);

  // Ce qui s'est passé à table depuis le dernier état reçu. Rien au premier état : c'est du passé.
  const history = gameState?.history;
  useEffect(() => {
    if (!history) return;
    const previous = previousHistory.current;
    previousHistory.current = history;
    if (previous) soundsForEvents(newHandEvents(previous, history)).forEach(playSound);
  }, [history]);

  useEffect(() => {
    if (!handResult) return;
    const rank = winningRank(handResult);
    playSound(`victoire-${winTier(rank)}`);
    // La voix annonce la combinaison juste après le son de victoire. Rien si tous se sont couchés.
    if (!rank) return;
    const timer = setTimeout(() => announceHand(rank), ANNOUNCE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [handResult]);

  // Le temps restant à l'instant où le tour commence ; il est relu à chaque nouveau tour.
  const endsInMs = gameState?.turn?.endsInMs ?? null;
  const endsInRef = useRef(endsInMs);
  useEffect(() => {
    endsInRef.current = endsInMs;
  });

  useEffect(() => {
    if (myTurnKey === null) return;
    playSound("tour");
    if (endsInRef.current === null) return;

    const endsAt = Date.now() + endsInRef.current;
    let lastTick: number | null = null;
    const interval = setInterval(() => {
      const seconds = Math.ceil((endsAt - Date.now()) / 1000);
      if (seconds >= 1 && seconds <= TICK_FROM_SECONDS && seconds !== lastTick) {
        lastTick = seconds;
        playSound("tictac");
      }
    }, 200);
    return () => clearInterval(interval);
  }, [myTurnKey]);
}
