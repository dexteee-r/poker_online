"use client";

import { useEffect, useState } from "react";

const URGENT_SECONDS = 10;

/**
 * TABLE-7 : temps restant du joueur dont c'est le tour, calé sur le serveur.
 * Lit `endsInMs` au montage : donner une nouvelle `key` quand le serveur renvoie un temps.
 */
export function TurnTimer({ endsInMs, limitMs }: { endsInMs: number; limitMs: number }) {
  const [seconds, setSeconds] = useState(Math.ceil(endsInMs / 1000));

  useEffect(() => {
    const endsAt = Date.now() + endsInMs;
    const interval = setInterval(() => setSeconds(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))), 200);
    return () => clearInterval(interval);
  }, [endsInMs]);

  return (
    <>
      <span
        role="timer"
        className={`absolute -right-2 -top-2 rounded-full border px-1.5 font-mono text-xs font-bold ${
          seconds <= URGENT_SECONDS
            ? "border-rose-500/50 bg-rose-950 text-rose-300"
            : "border-emerald-500/40 bg-emerald-950 text-emerald-300"
        }`}
      >
        {seconds}
      </span>
      <div className="absolute -bottom-px left-4 right-4 h-[3px] overflow-hidden rounded-full bg-emerald-500/20">
        {/* Délai négatif : la barre démarre là où en est déjà le tour. */}
        <div
          className="h-full animate-shrink bg-emerald-400"
          style={{ animationDuration: `${limitMs}ms`, animationDelay: `${endsInMs - limitMs}ms` }}
        />
      </div>
    </>
  );
}
