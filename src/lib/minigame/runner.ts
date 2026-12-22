/**
 * Moteur du mini-jeu de course : un petit dinosaure saute les piles de jetons et se baisse
 * sous les cartes volantes. Fonctions pures, sans dessin : testables et rejouables.
 * Coordonnées : x vers la droite, `y` = hauteur du saut (0 = au sol).
 */

export const RUNNER = {
  width: 800,
  height: 220,
  groundY: 190, // ligne du sol, en pixels depuis le haut
  dinoX: 70,
  dinoWidth: 40,
  dinoHeight: 44,
  duckHeight: 24,
  gravity: 2600, // px/s²
  fastFall: 3, // gravité multipliée si on se baisse en l'air
  jumpVelocity: 860, // px/s
  startSpeed: 320, // px/s
  maxSpeed: 720,
  acceleration: 8, // px/s par seconde
  pixelsPerPoint: 32, // 10 points/s au départ, 22,5 au plus
  cardHeight: 30,
  cardClearance: 30, // espace entre le sol et le bas d'une carte volante
  cardsFromScore: 150, // les cartes volantes arrivent ensuite
} as const;

export type ObstacleKind = "stack" | "card";

export interface Obstacle {
  kind: ObstacleKind;
  x: number;
  width: number;
  height: number;
  bottom: number; // hauteur du bas de l'obstacle au-dessus du sol
  variant: number; // couleur ou enseigne, pour le dessin
}

export interface RunnerState {
  speed: number;
  y: number;
  vy: number;
  ducking: boolean;
  obstacles: Obstacle[];
  untilNextObstacle: number; // en pixels
  score: number;
  elapsed: number; // secondes
  over: boolean;
  seed: number;
}

export interface RunnerInput {
  jump: boolean;
  duck: boolean;
}

/** Générateur pseudo-aléatoire (mulberry32) : même graine, même course. */
function nextRandom(seed: number): [number, number] {
  const s = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, s];
}

export function createRunner(seed: number): RunnerState {
  return {
    speed: RUNNER.startSpeed,
    y: 0,
    vy: 0,
    ducking: false,
    obstacles: [],
    untilNextObstacle: RUNNER.width * 0.6,
    score: 0,
    elapsed: 0,
    over: false,
    seed: seed | 0,
  };
}

function spawn(state: RunnerState): { obstacle: Obstacle; gap: number; seed: number } {
  let seed = state.seed;
  const roll = (): number => {
    const [value, next] = nextRandom(seed);
    seed = next;
    return value;
  };

  const flying = state.score >= RUNNER.cardsFromScore && roll() < 0.3;
  const obstacle: Obstacle = flying
    ? {
        kind: "card",
        x: RUNNER.width,
        width: 44,
        height: RUNNER.cardHeight,
        bottom: RUNNER.cardClearance,
        variant: Math.floor(roll() * 4),
      }
    : {
        kind: "stack",
        x: RUNNER.width,
        width: 26 + Math.floor(roll() * 2) * 18, // une ou deux piles
        height: 22 + Math.floor(roll() * 4) * 7,
        bottom: 0,
        variant: Math.floor(roll() * 4),
      };
  // Écart en temps plutôt qu'en pixels : il reste jouable quand la vitesse monte.
  const gap = state.speed * (0.75 + roll() * 0.9);
  return { obstacle, gap, seed };
}

function hits(state: RunnerState, o: Obstacle): boolean {
  const margin = 6; // hitbox un peu plus petite que le dessin : un frôlement passe
  const dinoHeight = state.ducking ? RUNNER.duckHeight : RUNNER.dinoHeight;
  const dinoLeft = RUNNER.dinoX + margin;
  const dinoRight = RUNNER.dinoX + RUNNER.dinoWidth - margin;
  const dinoBottom = state.y;
  const dinoTop = state.y + dinoHeight - margin;
  const overlapX = o.x < dinoRight && o.x + o.width > dinoLeft;
  const overlapY = o.bottom < dinoTop && o.bottom + o.height > dinoBottom + margin / 2;
  return overlapX && overlapY;
}

/** Avance la course de `dt` secondes. */
export function stepRunner(state: RunnerState, dt: number, input: RunnerInput): RunnerState {
  if (state.over) return state;
  const step = Math.min(Math.max(dt, 0), 0.05); // un onglet en pause ne téléporte pas le dinosaure

  const speed = Math.min(RUNNER.maxSpeed, state.speed + RUNNER.acceleration * step);
  const onGround = state.y === 0;

  let vy = state.vy;
  if (input.jump && onGround) vy = RUNNER.jumpVelocity;
  const gravity = input.duck && !onGround ? RUNNER.gravity * RUNNER.fastFall : RUNNER.gravity;
  vy -= gravity * step;
  let y = state.y + vy * step;
  if (y <= 0) {
    y = 0;
    vy = 0;
  }

  const distance = speed * step;
  let obstacles = state.obstacles
    .map((o) => ({ ...o, x: o.x - distance }))
    .filter((o) => o.x + o.width > 0);

  let untilNextObstacle = state.untilNextObstacle - distance;
  let seed = state.seed;
  const score = state.score + distance / RUNNER.pixelsPerPoint;
  if (untilNextObstacle <= 0) {
    const next = spawn({ ...state, speed, score, seed });
    obstacles = [...obstacles, next.obstacle];
    untilNextObstacle = next.gap;
    seed = next.seed;
  }

  const next: RunnerState = {
    speed,
    y,
    vy,
    ducking: input.duck && y === 0,
    obstacles,
    untilNextObstacle,
    score,
    elapsed: state.elapsed + step,
    over: false,
    seed,
  };
  return { ...next, over: obstacles.some((o) => hits(next, o)) };
}
