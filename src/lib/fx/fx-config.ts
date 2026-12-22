import type { HandRank } from "../types/game";

/**
 * Sons et animations du jeu, décrits dans public/fx/fx.json. Pour mettre ses propres fichiers :
 * les déposer dans public/fx/ et changer le nom dans fx.json, sans toucher au code.
 */
export const SOUND_NAMES = [
  "carte",
  "jeton",
  "tour",
  "tictac",
  "tapis",
  "victoire-petite",
  "victoire-moyenne",
  "victoire-grande",
  "victoire-legendaire",
  "musique",
] as const;
export type SoundName = (typeof SOUND_NAMES)[number];

/** Moments qui peuvent avoir une animation fournie : chaque combinaison gagnante, le tapis, son tour. */
export type AnimationName = HandRank | "victoire" | "tapis" | "tour";
const HAND_RANKS: readonly HandRank[] = [
  "high_card", "one_pair", "two_pair", "three_of_a_kind", "straight", "flush",
  "full_house", "four_of_a_kind", "straight_flush", "royal_flush",
];
const ANIMATION_NAMES: readonly AnimationName[] = [
  "victoire", "high_card", "one_pair", "two_pair", "three_of_a_kind", "straight", "flush",
  "full_house", "four_of_a_kind", "straight_flush", "royal_flush", "tapis", "tour",
];

export interface FxAnimation {
  src: string;
  kind: "video" | "image";
}

export interface FxConfig {
  sounds: Partial<Record<SoundName, string>>;
  /** Enregistrement qui annonce chaque combinaison gagnante. Absent : voix de synthèse du navigateur. */
  voices: Partial<Record<HandRank, string>>;
  animations: Partial<Record<AnimationName, FxAnimation>>;
}

export const FX_BASE = "/fx/";

// Un chemin simple, dans public/fx : ni adresse d'un autre site, ni remontée de dossier.
const SAFE_PATH = /^(?!.*\.\.)[\w\-/ .]+$/;
const SOUND_EXT = /\.(wav|mp3|ogg|m4a|aac|webm)$/i;
const VIDEO_EXT = /\.(webm|mp4)$/i;
const IMAGE_EXT = /\.(gif|webp|png|apng|avif)$/i;

const fxPath = (file: string) => FX_BASE + encodeURI(file);

/** Lit fx.json. Une entrée absente ou invalide est ignorée : le jeu garde alors son effet par défaut. */
export function parseFxConfig(raw: unknown): FxConfig {
  const config: FxConfig = { sounds: {}, voices: {}, animations: {} };
  if (typeof raw !== "object" || raw === null) return config;
  const { sons, voix, animations } = raw as Record<string, unknown>;

  if (typeof sons === "object" && sons !== null) {
    for (const name of SOUND_NAMES) {
      const file = (sons as Record<string, unknown>)[name];
      if (typeof file === "string" && SAFE_PATH.test(file) && SOUND_EXT.test(file)) config.sounds[name] = fxPath(file);
    }
  }
  if (typeof voix === "object" && voix !== null) {
    for (const rank of HAND_RANKS) {
      const file = (voix as Record<string, unknown>)[rank];
      if (typeof file === "string" && SAFE_PATH.test(file) && SOUND_EXT.test(file)) config.voices[rank] = fxPath(file);
    }
  }
  if (typeof animations === "object" && animations !== null) {
    for (const name of ANIMATION_NAMES) {
      const file = (animations as Record<string, unknown>)[name];
      if (typeof file !== "string" || !SAFE_PATH.test(file)) continue;
      if (VIDEO_EXT.test(file)) config.animations[name] = { src: fxPath(file), kind: "video" };
      else if (IMAGE_EXT.test(file)) config.animations[name] = { src: fxPath(file), kind: "image" };
    }
  }
  return config;
}

/**
 * Animation à jouer, ou null pour l'effet par défaut : rien de déclaré, fichier qui n'a pas pu
 * se charger, ou animations réduites par le système (on ne joue alors aucune vidéo).
 */
export function pickAnimation(
  config: FxConfig | null,
  name: AnimationName,
  fallback: AnimationName | undefined,
  { reducedMotion, failed }: { reducedMotion: boolean; failed: (src: string) => boolean }
): FxAnimation | null {
  const animation = config?.animations[name] ?? (fallback ? config?.animations[fallback] : undefined);
  if (!animation || reducedMotion || failed(animation.src)) return null;
  return animation;
}

let loading: Promise<FxConfig> | null = null;

/** fx.json, lu une seule fois par page. */
export function loadFxConfig(): Promise<FxConfig> {
  loading ??= fetch(FX_BASE + "fx.json")
    .then((res) => (res.ok ? res.json() : null))
    .then(parseFxConfig)
    .catch(() => parseFxConfig(null));
  return loading;
}
