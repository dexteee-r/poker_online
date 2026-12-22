"use client";

import { useEffect, useSyncExternalStore } from "react";
import { loadFxConfig, type FxConfig } from "./fx-config";

/**
 * Vidéos d'animation : préchargement à l'entrée dans la table (sinon elles arrivent après la
 * fin de la main), et liste de celles qui n'ont pas pu se charger, pour revenir aux confettis.
 */

const failed = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function markVideoFailed(src: string): void {
  if (failed.has(src)) return;
  failed.add(src);
  version++;
  listeners.forEach((l) => l());
}

export const isVideoFailed = (src: string) => failed.has(src);

/** Vrai si cette vidéo a déjà échoué (préchargement ou lecture). */
export function useVideoFailed(src: string | undefined): boolean {
  useSyncExternalStore(subscribe, () => version, () => 0);
  return src !== undefined && failed.has(src);
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeMotion(listener: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

/** Le système demande moins d'animations : pas de vidéo, l'effet discret suffit. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribeMotion, () => window.matchMedia(REDUCED_MOTION).matches, () => false);
}

const preloaded = new Set<string>();

/** Télécharge chaque vidéo déclarée une seule fois : la lecture la prendra ensuite dans le cache. */
export function preloadVideos(config: FxConfig): void {
  for (const animation of Object.values(config.animations)) {
    if (animation?.kind !== "video" || preloaded.has(animation.src)) continue;
    preloaded.add(animation.src);
    fetch(animation.src)
      .then((res) => (res.ok ? res.blob() : Promise.reject(new Error(String(res.status)))))
      .catch(() => markVideoFailed(animation.src));
  }
}

/** À appeler par la page de la table. Rien n'est téléchargé si le joueur réduit les animations. */
export function usePreloadFxVideos(): void {
  const reduced = usePrefersReducedMotion();
  useEffect(() => {
    if (!reduced) void loadFxConfig().then(preloadVideos);
  }, [reduced]);
}
