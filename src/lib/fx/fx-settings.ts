/** Réglages du son, propres à chaque navigateur. */
export interface FxSettings {
  soundOn: boolean;
  volume: number; // 0 à 1
  musicOn: boolean; // coupée au départ : on joue souvent en appel vocal
  musicVolume: number; // 0 à 1
}

export const DEFAULT_FX_SETTINGS: FxSettings = { soundOn: true, volume: 0.7, musicOn: false, musicVolume: 0.3 };
export const FX_SETTINGS_KEY = "high-roller-son";

const clamp01 = (value: unknown, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;

/** Réglages enregistrés, complétés par ceux par défaut si le texte est abîmé ou incomplet. */
export function parseFxSettings(text: string | null): FxSettings {
  let raw: Record<string, unknown> = {};
  try {
    const parsed: unknown = text ? JSON.parse(text) : null;
    if (typeof parsed === "object" && parsed !== null) raw = parsed as Record<string, unknown>;
  } catch {
    // texte abîmé : réglages par défaut
  }
  const d = DEFAULT_FX_SETTINGS;
  return {
    soundOn: typeof raw.soundOn === "boolean" ? raw.soundOn : d.soundOn,
    volume: clamp01(raw.volume, d.volume),
    musicOn: typeof raw.musicOn === "boolean" ? raw.musicOn : d.musicOn,
    musicVolume: clamp01(raw.musicVolume, d.musicVolume),
  };
}
