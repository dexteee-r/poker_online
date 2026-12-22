"use client";

import { useEffect, useMemo, useState } from "react";
import { loadFxConfig, pickAnimation, type AnimationName, type FxAnimation, type FxConfig } from "@/lib/fx/fx-config";
import type { WinTier } from "@/lib/fx/game-events";
import { isVideoFailed, markVideoFailed, usePrefersReducedMotion, useVideoFailed } from "@/lib/fx/video-store";

/** fx.json, une fois chargé. */
function useFxConfig(): FxConfig | null {
  const [config, setConfig] = useState<FxConfig | null>(null);
  useEffect(() => {
    let alive = true;
    void loadFxConfig().then((c) => alive && setConfig(c));
    return () => {
      alive = false;
    };
  }, []);
  return config;
}

// Les vidéos ont un fond opaque : les bords s'effacent en dégradé. Pas de mix-blend-mode,
// qui rendrait transparents les noirs de l'image (la robe de la mascotte).
const SOFT_EDGES: React.CSSProperties = {
  maskImage: "radial-gradient(closest-side, #000 62%, transparent 100%)",
  WebkitMaskImage: "radial-gradient(closest-side, #000 62%, transparent 100%)",
};

/**
 * Animation choisie dans fx.json, ou null s'il faut l'effet par défaut : rien de déclaré,
 * fichier qui n'a pas pu se charger, ou animations réduites par le système.
 */
function usePlayableAnimation(name: AnimationName, fallback?: AnimationName): FxAnimation | null {
  const config = useFxConfig();
  const reducedMotion = usePrefersReducedMotion();
  useVideoFailed(undefined); // se réabonne : un échec de chargement relance le rendu
  return pickAnimation(config, name, fallback, { reducedMotion, failed: isVideoFailed });
}

/** Animation fournie par l'utilisateur (vidéo ou image animée), jouée une fois. */
function CustomAnimation({ animation, className, style }: { animation: FxAnimation; className: string; style?: React.CSSProperties }) {
  const onError = () => markVideoFailed(animation.src); // on revient à l'effet par défaut
  return animation.kind === "video" ? (
    <video src={animation.src} autoPlay muted playsInline preload="auto" onError={onError} className={className} style={style} />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element -- GIF ou WebP animé : next/image le figerait
    <img src={animation.src} alt="" onError={onError} className={className} style={style} />
  );
}

/**
 * Vidéo de victoire de la combinaison. À placer SOUS les cartes et les sièges : elle reste
 * visible autour, et le tableau reste lisible. Rien si l'effet par défaut s'applique.
 */
export function WinVideo({ animationName, seed }: { animationName: AnimationName; seed: string }) {
  const animation = usePlayableAnimation(animationName, "victoire");
  if (!animation) return null;
  return (
    <div
      key={seed}
      aria-hidden
      className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center overflow-hidden rounded-[inherit] animate-fx-fade-long"
    >
      <CustomAnimation animation={animation} className="aspect-square h-[96%] max-w-full object-cover" style={SOFT_EDGES} />
    </div>
  );
}

/** Générateur de nombres pseudo-aléatoires : les mêmes particules à chaque rendu d'une même victoire. */
function seeded(seedText: string) {
  let seed = [...seedText].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 2654435761), 1);
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TIER_STYLE: Record<WinTier, { confetti: number; colors: string[]; title: string }> = {
  petite: { confetti: 0, colors: [], title: "text-emerald-300" },
  moyenne: { confetti: 28, colors: ["#34d399", "#a7f3d0", "#fbbf24"], title: "text-emerald-200" },
  grande: { confetti: 60, colors: ["#fbbf24", "#f472b6", "#60a5fa", "#34d399"], title: "text-amber-200" },
  legendaire: { confetti: 110, colors: ["#fde047", "#fbbf24", "#f59e0b", "#ffffff", "#f472b6"], title: "text-yellow-200" },
};

/** Confettis qui tombent, ou petites étincelles qui montent pour une victoire modeste. */
function Particles({ tier, seed }: { tier: WinTier; seed: string }) {
  const particles = useMemo(() => {
    const random = seeded(seed);
    const { confetti, colors } = TIER_STYLE[tier];
    if (confetti === 0) {
      return Array.from({ length: 10 }, (_, i) => ({
        key: i,
        className: "absolute h-2 w-2 rounded-full bg-emerald-300 motion-safe:animate-fx-rise",
        style: { left: `${35 + random() * 30}%`, top: "55%", animationDuration: `${0.9 + random() * 0.8}s`, animationDelay: `${random() * 0.4}s` },
      }));
    }
    return Array.from({ length: confetti }, (_, i) => ({
      key: i,
      className: `absolute -top-4 motion-safe:animate-fx-confetti ${i % 3 === 0 ? "h-2 w-2 rounded-full" : "h-3 w-1.5 rounded-sm"}`,
      style: {
        left: `${random() * 100}%`,
        backgroundColor: colors[i % colors.length],
        animationDuration: `${1.6 + random() * 1.6}s`,
        animationDelay: `${random() * 0.6}s`,
        "--drift": `${(random() - 0.5) * 160}px`,
        "--spin": `${(random() - 0.5) * 1440}deg`,
      } as React.CSSProperties,
    }));
  }, [tier, seed]);

  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden motion-reduce:hidden">
      {particles.map(({ key, ...p }) => <span key={key} {...p} />)}
    </div>
  );
}

interface WinCelebrationProps {
  tier: WinTier;
  animationName: AnimationName; // la combinaison gagnante, ou "victoire" sans abattage
  title: string; // « Bob gagne 300 »
  subtitle?: string; // « avec un Full »
  seed: string; // change à chaque main : rejoue l'animation
}

/** Fête de fin de main, plus grande selon la combinaison gagnante. */
export function WinCelebration({ tier, animationName, title, subtitle, seed }: WinCelebrationProps) {
  // La vidéo, s'il y en a une, est affichée sous le tableau par WinVideo : ici, pas de confettis en plus.
  const video = usePlayableAnimation(animationName, "victoire");
  const big = tier === "grande" || tier === "legendaire";

  return (
    <div
      key={seed}
      className={`pointer-events-none absolute inset-0 z-30 rounded-[inherit] animate-fx-fade-long ${
        tier === "legendaire" ? "bg-yellow-500/10" : big ? "bg-amber-500/5" : ""
      }`}
    >
      {/* Deux éléments : une seule animation CSS par élément, sinon la secousse empêcherait le fondu. */}
      <div className={`relative h-full ${tier === "legendaire" ? "motion-safe:animate-fx-shake" : ""}`}>
      {!video && <Particles tier={tier} seed={seed} />}
      {/* Collé en haut de la table : les cartes du tableau restent lisibles pendant l'abattage. */}
      <div className="absolute inset-x-0 top-3 flex justify-center">
      <div className="rounded-2xl bg-zinc-950/80 px-6 py-2 text-center backdrop-blur-sm motion-safe:animate-fx-pop">
        <p className={`font-black uppercase tracking-tight ${TIER_STYLE[tier].title} ${big ? "text-2xl md:text-4xl" : "text-lg md:text-2xl"}`}>
          {title}
        </p>
        {subtitle && <p className="mt-1 text-sm text-zinc-300 md:text-base">{subtitle}</p>}
      </div>
      </div>
      </div>
    </div>
  );
}

/** « TAPIS ! » en grand quand un joueur mise tout. */
export function AllInBanner({ name, seed }: { name: string; seed: string }) {
  const custom = usePlayableAnimation("tapis");
  return (
    <div
      key={seed}
      className="pointer-events-none absolute inset-0 z-30 rounded-[inherit] bg-[radial-gradient(circle,rgba(244,63,94,0.25),transparent_65%)] animate-fx-fade"
    >
      <div className="flex h-full flex-col items-center justify-center motion-safe:animate-fx-shake">
      {custom && <CustomAnimation animation={custom} className="max-h-[60%] max-w-[70%] object-contain" />}
      <p className="text-5xl font-black uppercase italic text-rose-400 drop-shadow-[0_0_25px_rgba(244,63,94,0.8)] md:text-7xl motion-safe:animate-fx-slam">
        Tapis !
      </p>
      <p className="mt-2 text-sm font-bold uppercase tracking-widest text-rose-200">{name} mise tout</p>
      </div>
    </div>
  );
}

/** « À toi de jouer », bref, au début de son tour. */
export function TurnBanner({ seed }: { seed: string }) {
  const custom = usePlayableAnimation("tour");
  return (
    <div key={seed} className="pointer-events-none absolute inset-x-0 top-1/3 z-30 flex flex-col items-center animate-fx-fade">
      {custom && <CustomAnimation animation={custom} className="max-h-40 max-w-[70%] object-contain" />}
      <p className="rounded-full border border-emerald-400/40 bg-emerald-950/90 px-6 py-2 text-sm font-black uppercase tracking-widest text-emerald-300 shadow-[0_0_40px_rgba(16,185,129,0.35)] motion-safe:animate-fx-pop">
        À toi de jouer
      </p>
    </div>
  );
}
