"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Nombre qui défile jusqu'à sa nouvelle valeur au lieu de sauter. Saut direct si le joueur a
 * demandé moins d'animations.
 */
export function useCountUp(target: number, durationMs = 450): number {
  const [shown, setShown] = useState(target);
  const from = useRef(target);

  useEffect(() => {
    const start = from.current;
    from.current = target;
    if (start === target) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = reduced ? 1 : Math.min(1, (now - t0) / durationMs);
      const eased = 1 - (1 - t) ** 3;
      setShown(Math.round(start + (target - start) * eased));
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [target, durationMs]);

  return shown;
}
