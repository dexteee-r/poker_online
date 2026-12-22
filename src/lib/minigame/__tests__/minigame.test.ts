import { describe, expect, it } from "vitest";
import { acceptedScore, chipsForScore, MAX_POINTS_PER_SECOND, rebuyCap, SCORE_FOR_CAP } from "../rules";
import { createRunner, RUNNER, stepRunner, type RunnerInput, type RunnerState } from "../runner";

const FRAME = 1 / 60;

/** Joueur automatique : saute les piles, se baisse sous les cartes. */
function bot(state: RunnerState): RunnerInput {
  const front = RUNNER.dinoX + RUNNER.dinoWidth;
  const next = state.obstacles.find((o) => o.x + o.width > RUNNER.dinoX);
  if (!next) return { jump: false, duck: false };
  const distance = next.x - front;
  if (next.kind === "card") return { jump: false, duck: distance < 40 };
  return { jump: distance < state.speed * 0.12 + 8, duck: false };
}

function run(seed: number, seconds: number, play: (s: RunnerState) => RunnerInput): RunnerState {
  let state = createRunner(seed);
  for (let i = 0; i < seconds * 60 && !state.over; i++) state = stepRunner(state, FRAME, play(state));
  return state;
}

describe("mini-jeu : la course", () => {
  it("sans rien faire, on finit par percuter une pile de jetons", () => {
    const end = run(1, 30, () => ({ jump: false, duck: false }));
    expect(end.over).toBe(true);
    expect(end.elapsed).toBeLessThan(5);
  });

  it("un bon joueur peut atteindre le plafond, quelle que soit la course", () => {
    for (const seed of [1, 2, 3, 42, 1234]) {
      const end = run(seed, 120, bot);
      expect(end.score, `course ${seed}`).toBeGreaterThanOrEqual(SCORE_FOR_CAP);
    }
  });

  it("se baisser fait passer sous une carte volante, rester debout non", () => {
    const card = { kind: "card" as const, x: RUNNER.dinoX + 60, width: 44, height: RUNNER.cardHeight, bottom: RUNNER.cardClearance, variant: 0 };
    const start: RunnerState = { ...createRunner(7), obstacles: [card], untilNextObstacle: 1e9 };
    const through = (duck: boolean) => {
      let s = start;
      for (let i = 0; i < 40 && !s.over; i++) s = stepRunner(s, FRAME, { jump: false, duck });
      return s.over;
    };
    expect(through(true)).toBe(false);
    expect(through(false)).toBe(true);
  });

  it("même graine, même course", () => {
    expect(run(99, 20, bot)).toEqual(run(99, 20, bot));
  });

  it("on ne marque jamais plus vite que ce que le serveur accepte", () => {
    const end = run(5, 200, bot);
    expect(end.elapsed).toBeGreaterThan(60); // la vitesse maximale a été atteinte
    expect(end.score / end.elapsed).toBeLessThanOrEqual(MAX_POINTS_PER_SECOND);
    expect(RUNNER.maxSpeed / RUNNER.pixelsPerPoint).toBeLessThanOrEqual(MAX_POINTS_PER_SECOND);
  });

  it("un onglet en pause ne fait pas sauter de temps", () => {
    const after = stepRunner(createRunner(3), 10, { jump: false, duck: false });
    expect(after.elapsed).toBeCloseTo(0.05);
  });
});

describe("mini-jeu : jetons et triche", () => {
  it("plafond à la moitié de la mise, proportionnel au score", () => {
    expect(rebuyCap(1000)).toBe(500);
    expect(chipsForScore(0, 1000)).toBe(0);
    expect(chipsForScore(SCORE_FOR_CAP / 2, 1000)).toBe(250);
    expect(chipsForScore(SCORE_FOR_CAP, 1000)).toBe(500);
    expect(chipsForScore(SCORE_FOR_CAP * 10, 5000)).toBe(2500);
  });

  it("un score impossible vu la durée est ramené au possible", () => {
    expect(acceptedScore(5000, 10_000)).toBe(10 * MAX_POINTS_PER_SECOND);
    expect(acceptedScore(120.9, 60_000)).toBe(120);
  });

  it.each([["négatif", -5], ["texte", "999"], ["infini", Infinity], ["absent", undefined]])(
    "un score %s vaut 0",
    (_label, claimed) => expect(acceptedScore(claimed, 60_000)).toBe(0)
  );
});
