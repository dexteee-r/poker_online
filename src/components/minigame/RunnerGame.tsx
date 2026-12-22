"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Play, RotateCcw } from "lucide-react";
import { createRunner, RUNNER, stepRunner, type Obstacle, type RunnerState } from "@/lib/minigame/runner";
import { playSound } from "@/lib/fx/sound-player";

const CHIP_COLORS = ["#e11d48", "#0284c7", "#059669", "#27272a"];
const SUITS = [
  { symbol: "♥", color: "#e11d48" },
  { symbol: "♠", color: "#18181b" },
  { symbol: "♦", color: "#e11d48" },
  { symbol: "♣", color: "#18181b" },
];
const JUMP_BUFFER_MS = 120; // un appui juste avant l'atterrissage compte quand même

type Phase = "ready" | "running" | "over";

function drawDino(ctx: CanvasRenderingContext2D, state: RunnerState, time: number) {
  const { dinoX: x, dinoWidth: w, groundY } = RUNNER;
  const h = state.ducking ? RUNNER.duckHeight : RUNNER.dinoHeight;
  const bottom = groundY - state.y;
  const top = bottom - h;

  // Queue, dos à pointes, corps arrondi, ventre clair, tête et œil.
  ctx.fillStyle = "#047857";
  ctx.beginPath();
  ctx.moveTo(x + 4, bottom - h * 0.45);
  ctx.lineTo(x - 14, bottom - h * 0.25);
  ctx.lineTo(x + 6, bottom - h * 0.2);
  ctx.fill();

  ctx.fillStyle = "#f59e0b";
  for (let i = 0; i < 3; i++) {
    const sx = x + 6 + i * 9;
    ctx.beginPath();
    ctx.moveTo(sx, top + 6);
    ctx.lineTo(sx + 4, top - 3);
    ctx.lineTo(sx + 8, top + 6);
    ctx.fill();
  }

  ctx.fillStyle = "#10b981";
  ctx.beginPath();
  ctx.roundRect(x, top + 2, w - 6, h - 8, 12);
  ctx.fill();
  ctx.fillStyle = "#a7f3d0";
  ctx.beginPath();
  ctx.roundRect(x + 8, top + h * 0.45, w - 20, h * 0.35, 8);
  ctx.fill();

  const headY = state.ducking ? top + 8 : top + 4;
  ctx.fillStyle = "#10b981";
  ctx.beginPath();
  ctx.arc(x + w - 4, headY + 6, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(x + w - 1, headY + 3, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#09090b";
  ctx.beginPath();
  ctx.arc(x + w, headY + 3, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Pattes : elles alternent en courant, restent jointes en l'air.
  ctx.fillStyle = "#047857";
  const stride = state.y === 0 ? Math.floor(time * 12) % 2 : 0;
  ctx.fillRect(x + 8, bottom - 7 - (stride ? 3 : 0), 6, 7);
  ctx.fillRect(x + w - 20, bottom - 7 - (stride ? 0 : 3), 6, 7);
}

function drawObstacle(ctx: CanvasRenderingContext2D, o: Obstacle) {
  const bottom = RUNNER.groundY - o.bottom;
  if (o.kind === "card") {
    const top = bottom - o.height;
    ctx.fillStyle = "#fafafa";
    ctx.strokeStyle = "#d4d4d8";
    ctx.beginPath();
    ctx.roundRect(o.x, top, o.width, o.height, 5);
    ctx.fill();
    ctx.stroke();
    const suit = SUITS[o.variant % SUITS.length];
    ctx.fillStyle = suit.color;
    ctx.font = "bold 20px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(suit.symbol, o.x + o.width / 2, top + o.height / 2 + 1);
    return;
  }

  // Une ou deux piles de jetons vues de côté.
  const columns = o.width > 30 ? 2 : 1;
  const columnWidth = o.width / columns;
  const chipHeight = 7;
  for (let c = 0; c < columns; c++) {
    const count = Math.max(2, Math.round(o.height / chipHeight) - c);
    for (let i = 0; i < count; i++) {
      const y = bottom - (i + 1) * chipHeight;
      ctx.fillStyle = CHIP_COLORS[(o.variant + i + c) % CHIP_COLORS.length];
      ctx.beginPath();
      ctx.roundRect(o.x + c * columnWidth + 1, y, columnWidth - 2, chipHeight - 1, 3);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      for (let s = 0; s < 3; s++) ctx.fillRect(o.x + c * columnWidth + 4 + s * ((columnWidth - 10) / 2), y + 2, 3, 2);
    }
  }
}

function draw(ctx: CanvasRenderingContext2D, state: RunnerState, time: number) {
  const { width, height, groundY } = RUNNER;
  ctx.clearRect(0, 0, width, height);

  ctx.strokeStyle = "#3f3f46";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, groundY + 1);
  ctx.lineTo(width, groundY + 1);
  ctx.stroke();
  // Petits traits du sol qui défilent : ils donnent la vitesse.
  ctx.fillStyle = "#27272a";
  const offset = (state.elapsed * state.speed) % 60;
  for (let x = -offset; x < width; x += 60) ctx.fillRect(x, groundY + 8, 18, 2);

  state.obstacles.forEach((o) => drawObstacle(ctx, o));
  drawDino(ctx, state, time);

  ctx.fillStyle = "#e4e4e7";
  ctx.font = "bold 18px ui-monospace, monospace";
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillText(String(Math.floor(state.score)).padStart(5, "0"), width - 16, 14);
}

/**
 * Le jeu de course. `onStart` part au serveur au début d'une course (il chronomètre),
 * `onEnd` à la fin avec le score.
 */
export function RunnerGame({ onStart, onEnd }: { onStart: () => void; onEnd: (score: number) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<RunnerState>(createRunner(1));
  const input = useRef({ jumpUntil: 0, jumpHeld: false, duck: false });
  const [phase, setPhase] = useState<Phase>("ready");
  const [lastScore, setLastScore] = useState<number | null>(null);
  const callbacks = useRef({ onStart, onEnd });
  useEffect(() => {
    callbacks.current = { onStart, onEnd };
  });

  // Écran fixe, avec une netteté adaptée à l'écran (rétina).
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = RUNNER.width * ratio;
    canvas.height = RUNNER.height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw(ctx, stateRef.current, 0);
  }, []);

  useEffect(() => {
    if (phase !== "running") return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    let frame = 0;
    let previous = performance.now();
    const tick = (now: number) => {
      const dt = (now - previous) / 1000;
      previous = now;
      const held = input.current;
      const next = stepRunner(stateRef.current, dt, { jump: held.jumpHeld || now < held.jumpUntil, duck: held.duck });
      if (next.y > 0 && stateRef.current.y === 0) held.jumpUntil = 0; // l'appui a servi
      stateRef.current = next;
      draw(ctx, next, now / 1000);
      if (next.over) {
        playSound("carte");
        const score = Math.floor(next.score);
        setLastScore(score);
        setPhase("over");
        callbacks.current.onEnd(score);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [phase]);

  function start() {
    stateRef.current = createRunner(Math.floor(Math.random() * 2 ** 31));
    input.current = { jumpUntil: 0, jumpHeld: false, duck: false };
    callbacks.current.onStart();
    setPhase("running");
  }

  const jump = () => {
    input.current.jumpUntil = performance.now() + JUMP_BUFFER_MS;
  };

  // Clavier : Espace ou flèche du haut pour sauter, flèche du bas pour se baisser.
  useEffect(() => {
    const onKey = (e: KeyboardEvent, down: boolean) => {
      const jumpKey = e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW";
      const duckKey = e.code === "ArrowDown" || e.code === "KeyS";
      if (!jumpKey && !duckKey) return;
      e.preventDefault(); // pas de défilement de la page
      if (phase !== "running") return;
      if (jumpKey) {
        input.current.jumpHeld = down;
        if (down) input.current.jumpUntil = performance.now() + JUMP_BUFFER_MS;
      } else {
        input.current.duck = down;
      }
    };
    const onDown = (e: KeyboardEvent) => onKey(e, true);
    const onUp = (e: KeyboardEvent) => onKey(e, false);
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
    };
  }, [phase]);

  const duckDown = () => {
    input.current.duck = true;
  };
  const duckUp = () => {
    input.current.duck = false;
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/80">
        <canvas
          ref={canvasRef}
          onPointerDown={phase === "running" ? jump : undefined}
          aria-label="Mini-jeu : saute les piles de jetons, baisse-toi sous les cartes"
          className="block w-full touch-none select-none"
          style={{ aspectRatio: `${RUNNER.width} / ${RUNNER.height}` }}
        />
        {phase !== "running" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-zinc-950/60">
            {phase === "over" && lastScore !== null && (
              <p className="text-lg font-black text-white">Score : {lastScore}</p>
            )}
            <button
              onClick={start}
              autoFocus
              className="flex items-center gap-2 rounded-full bg-emerald-600 px-6 py-3 text-sm font-black uppercase tracking-wider text-white hover:bg-emerald-500"
            >
              {phase === "over" ? <RotateCcw size={16} /> : <Play size={16} />}
              {phase === "over" ? "Rejouer" : "Jouer"}
            </button>
          </div>
        )}
      </div>

      {/* Sur téléphone : deux gros boutons. Toucher le jeu fait aussi sauter. */}
      <div className="grid grid-cols-2 gap-3 md:hidden">
        <button
          onPointerDown={jump}
          disabled={phase !== "running"}
          className="flex touch-none select-none items-center justify-center gap-2 rounded-2xl border border-white/10 bg-zinc-900 py-4 font-bold text-zinc-200 active:bg-zinc-800 disabled:opacity-40"
        >
          <ArrowUp size={18} /> Sauter
        </button>
        <button
          onPointerDown={duckDown}
          onPointerUp={duckUp}
          onPointerLeave={duckUp}
          onPointerCancel={duckUp}
          disabled={phase !== "running"}
          className="flex touch-none select-none items-center justify-center gap-2 rounded-2xl border border-white/10 bg-zinc-900 py-4 font-bold text-zinc-200 active:bg-zinc-800 disabled:opacity-40"
        >
          <ArrowDown size={18} /> Se baisser
        </button>
      </div>
    </div>
  );
}
