"use client";

import { useEffect, useRef } from "react";
import { chipStyle } from "@/components/poker/ChipStack";
import { chipFlights, type ChipAnchor, type TableSnapshot } from "@/lib/fx/chip-flights";
import { chipsFor } from "@/lib/poker/chips";

const FLIGHT_MS = 650;
const CHIPS_PER_FLIGHT = 7;
const CHIP_STAGGER_MS = 45;

function anchorCenter(anchor: ChipAnchor): { x: number; y: number } | null {
  const el = document.querySelector(`[data-chip-anchor="${CSS.escape(anchor)}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/** Quelques jetons qui volent en arc d'un point à l'autre, l'un derrière l'autre. */
function fly(from: { x: number; y: number }, to: { x: number; y: number }, amount: number, delayMs: number) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const arc = Math.min(80, 30 + Math.hypot(dx, dy) * 0.15);
  chipsFor(amount, CHIPS_PER_FLIGHT).forEach((value, i) => {
    const chip = document.createElement("span");
    chip.className = "fx-chip";
    chip.setAttribute("aria-hidden", "true");
    Object.assign(chip.style, {
      position: "fixed",
      left: `${from.x - 11}px`,
      top: `${from.y - 6}px`,
      zIndex: "45",
      pointerEvents: "none",
      filter: "drop-shadow(0 6px 6px rgba(0,0,0,0.5))",
    });
    for (const [k, v] of Object.entries(chipStyle(value))) chip.style.setProperty(k, String(v));
    document.body.appendChild(chip);
    const jitter = (i % 3) - 1;
    const animation = chip.animate(
      [
        { transform: "translate(0, 0) scale(0.9) rotate(0deg)", opacity: 0 },
        { opacity: 1, offset: 0.12 },
        { transform: `translate(${dx / 2 + jitter * 6}px, ${dy / 2 - arc}px) scale(1.25) rotate(${jitter * 25}deg)`, offset: 0.5 },
        { transform: `translate(${dx + jitter * 4}px, ${dy}px) scale(1) rotate(0deg)`, opacity: 1, offset: 0.92 },
        { transform: `translate(${dx + jitter * 4}px, ${dy}px) scale(0.9)`, opacity: 0 },
      ],
      { duration: FLIGHT_MS, delay: delayMs + i * CHIP_STAGGER_MS, easing: "cubic-bezier(0.45, 0, 0.2, 1)", fill: "both" }
    );
    const remove = () => chip.remove();
    animation.onfinish = remove;
    animation.oncancel = remove;
  });
}

/**
 * Fait voler les jetons sur la table : les mises vers le pot en fin de tour, puis le pot vers le
 * gagnant. Les points de départ et d'arrivée sont repérés par `data-chip-anchor`.
 */
export function useChipFlights(snapshot: TableSnapshot) {
  const previous = useRef<TableSnapshot | null>(null);
  const key = JSON.stringify(snapshot);

  useEffect(() => {
    const next = JSON.parse(key) as TableSnapshot;
    const flights = chipFlights(previous.current, next);
    previous.current = next;
    if (flights.length === 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const flight of flights) {
      const from = anchorCenter(flight.from);
      const to = anchorCenter(flight.to);
      if (from && to) fly(from, to, flight.amount, flight.delayMs);
    }
  }, [key]);
}
