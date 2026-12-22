"use client";

import { useEffect, useSyncExternalStore } from "react";
import { loadFxConfig, type SoundName } from "./fx-config";
import { DEFAULT_FX_SETTINGS, FX_SETTINGS_KEY, parseFxSettings, type FxSettings } from "./fx-settings";

// Un seul lecteur pour toute la page : les réglages changés dans un menu s'appliquent partout.
let settings: FxSettings | null = null;
const listeners = new Set<() => void>();

function current(): FxSettings {
  settings ??= parseFxSettings(localStorage.getItem(FX_SETTINGS_KEY));
  return settings;
}

/** Réglages du moment, hors composant React. */
export function currentFxSettings(): FxSettings {
  return current();
}

export function updateFxSettings(change: Partial<FxSettings>): void {
  settings = { ...current(), ...change };
  try {
    localStorage.setItem(FX_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // navigation privée pleine : le réglage vaut pour cette page seulement
  }
  listeners.forEach((l) => l());
  syncMusic();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Réglages du son, à jour dans tous les composants. */
export function useFxSettings(): FxSettings {
  return useSyncExternalStore(subscribe, current, () => DEFAULT_FX_SETTINGS);
}

/** Joue un son, sans rien faire si le son est coupé, le fichier absent ou le navigateur réticent. */
export function playSound(name: Exclude<SoundName, "musique">): void {
  const { soundOn, volume } = current();
  if (!soundOn || volume === 0) return;
  void loadFxConfig().then(({ sounds }) => {
    const src = sounds[name];
    if (!src) return;
    const audio = new Audio(src);
    audio.volume = volume;
    // Refus du navigateur avant le premier clic sur la page : sans gravité, le son est juste perdu.
    audio.play().catch(() => {});
  });
}

// Musique : jouée seulement sur les pages qui la demandent (la table), et si le joueur l'a allumée.
let music: HTMLAudioElement | null = null;
let musicWanted = 0;

function syncMusic(): void {
  const { musicOn, musicVolume } = current();
  if (!musicOn || musicWanted === 0) {
    music?.pause();
    return;
  }
  void loadFxConfig().then(({ sounds }) => {
    if (!sounds.musique || musicWanted === 0 || !current().musicOn) return;
    music ??= Object.assign(new Audio(sounds.musique), { loop: true });
    music.volume = musicVolume;
    // Les navigateurs bloquent le son avant toute action du joueur : on réessaie à son premier clic.
    music.play().catch(() => window.addEventListener("pointerdown", syncMusic, { once: true }));
  });
}

/** Musique de fond tant que le composant est affiché. */
export function useBackgroundMusic(): void {
  useEffect(() => {
    musicWanted++;
    syncMusic();
    return () => {
      musicWanted--;
      syncMusic();
    };
  }, []);
}
