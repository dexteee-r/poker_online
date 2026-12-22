"use client";

import type { HandRank } from "../types/game";
import { loadFxConfig } from "./fx-config";
import { currentFxSettings } from "./sound-player";
import { announcement, pickFrenchVoice } from "./voice";

/** Les voix arrivent parfois après le chargement de la page : on attend le premier signal. */
function voicesReady(synth: SpeechSynthesis): Promise<SpeechSynthesisVoice[]> {
  const now = synth.getVoices();
  if (now.length > 0) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => resolve(synth.getVoices());
    synth.addEventListener("voiceschanged", done, { once: true });
    setTimeout(done, 1500); // certains navigateurs ne préviennent jamais
  });
}

/**
 * Une voix féminine annonce la combinaison gagnante, en français. Un enregistrement déclaré dans
 * fx.json (section « voix ») passe en premier ; sinon la voix de synthèse du navigateur.
 * Rien si le son est coupé, ou si l'appareil n'a aucune voix française.
 */
export function announceHand(rank: HandRank): void {
  const { soundOn, volume } = currentFxSettings();
  if (!soundOn || volume === 0) return;
  void loadFxConfig().then(async ({ voices }) => {
    const file = voices[rank];
    if (file) {
      const audio = new Audio(file);
      audio.volume = volume;
      audio.play().catch(() => {});
      return;
    }
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    const voice = pickFrenchVoice(await voicesReady(synth));
    if (!voice) return;
    const utterance = new SpeechSynthesisUtterance(announcement(rank));
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.volume = volume;
    synth.cancel(); // pas d'annonces qui s'empilent
    synth.speak(utterance);
  });
}
