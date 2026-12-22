// Fabrique les sons provisoires du jeu (fichiers WAV dans public/fx/sounds/).
// Tout est synthétisé ici : aucun son ne vient d'ailleurs, donc aucun droit d'auteur.
// Usage : node scripts/generate-sounds.mjs
import fs from "node:fs";
import path from "node:path";

const RATE = 22050;
const OUT = path.join(import.meta.dirname, "..", "public", "fx", "sounds");

/** Note → fréquence. "A4" = 440 Hz. */
function freq(note) {
  const names = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
  const m = /^([A-G])(#|b)?(\d)$/.exec(note);
  const semis = names[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (Number(m[3]) - 4) * 12;
  return 440 * 2 ** (semis / 12);
}

/** Piste vide de `seconds` secondes, à remplir avec `add`. */
function track(seconds) {
  return new Float32Array(Math.ceil(seconds * RATE));
}

/**
 * Ajoute une note : `tone` donne l'onde, l'enveloppe monte en `attack` puis décroît avec `decay`.
 * Plusieurs harmoniques donnent un son plus doux qu'une sinusoïde pure.
 */
function add(buf, { at, dur, f, gain = 0.3, attack = 0.005, decay = 4, harmonics = [1], tone = Math.sin }) {
  const start = Math.floor(at * RATE);
  const n = Math.floor(dur * RATE);
  for (let i = 0; i < n && start + i < buf.length; i++) {
    const t = i / RATE;
    const env = Math.min(1, t / attack) * Math.exp(-decay * t) * Math.min(1, (dur - t) * 50);
    let s = 0;
    harmonics.forEach((h, k) => (s += h * tone(2 * Math.PI * f * (k + 1) * t)));
    buf[start + i] += gain * env * s;
  }
}

/** Bruit filtré (souffle d'une carte, charleston). `bright` proche de 1 : plus aigu. */
function noise(buf, { at, dur, gain = 0.2, decay = 20, bright = 0.5 }) {
  const start = Math.floor(at * RATE);
  let last = 0;
  for (let i = 0; i < dur * RATE && start + i < buf.length; i++) {
    const t = i / RATE;
    const white = Math.random() * 2 - 1;
    last = bright * white + (1 - bright) * last; // filtre passe-bas simple
    buf[start + i] += gain * Math.exp(-decay * t) * Math.min(1, t * 400) * last;
  }
}

/** Écrit un WAV 16 bits mono, normalisé pour ne jamais saturer. */
function save(name, buf) {
  const peak = buf.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1;
  const scale = Math.min(1, 0.9 / peak);
  const data = Buffer.alloc(buf.length * 2);
  buf.forEach((v, i) => data.writeInt16LE(Math.round(v * scale * 32767), i * 2));
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  fs.writeFileSync(path.join(OUT, `${name}.wav`), Buffer.concat([header, data]));
  console.log(`${name}.wav  ${(buf.length / RATE).toFixed(1)} s`);
}

const BELL = [1, 0.4, 0.15, 0.08];
const arpeggio = (buf, notes, { at = 0, step = 0.09, dur = 0.5, gain = 0.25 } = {}) =>
  notes.forEach((n, i) => add(buf, { at: at + i * step, dur, f: freq(n), gain, decay: 5, harmonics: BELL }));

fs.mkdirSync(OUT, { recursive: true });

// Carte distribuée : un souffle court.
let b = track(0.15);
noise(b, { at: 0, dur: 0.15, gain: 0.5, decay: 30, bright: 0.35 });
save("carte", b);

// Jetons posés : deux petits chocs clairs.
b = track(0.2);
[0, 0.05].forEach((at, i) => add(b, { at, dur: 0.12, f: 2600 + i * 400, gain: 0.25, decay: 45, harmonics: [1, 0.5, 0.3] }));
noise(b, { at: 0, dur: 0.1, gain: 0.15, decay: 60, bright: 0.9 });
save("jeton", b);

// C'est ton tour : deux notes montantes.
b = track(0.7);
add(b, { at: 0, dur: 0.5, f: freq("E5"), gain: 0.3, decay: 5, harmonics: BELL });
add(b, { at: 0.14, dur: 0.55, f: freq("A5"), gain: 0.3, decay: 4, harmonics: BELL });
save("tour", b);

// Tic-tac des dernières secondes : un bloc de bois.
b = track(0.08);
add(b, { at: 0, dur: 0.08, f: 1250, gain: 0.5, decay: 70, harmonics: [1, 0.3] });
save("tictac", b);

// Tapis : une montée, puis un coup sourd.
b = track(1.3);
for (let i = 0; i < 0.6 * RATE; i++) {
  const t = i / RATE;
  b[i] += 0.18 * (t / 0.6) * Math.sin(2 * Math.PI * (200 * t + 700 * t * t));
}
add(b, { at: 0.6, dur: 0.7, f: 55, gain: 0.8, decay: 5, harmonics: [1, 0.5, 0.25] });
noise(b, { at: 0.6, dur: 0.5, gain: 0.3, decay: 9, bright: 0.2 });
save("tapis", b);

// Victoires, de la plus modeste à la plus rare.
b = track(0.8);
arpeggio(b, ["C5", "E5", "G5"]);
save("victoire-petite", b);

b = track(1.2);
arpeggio(b, ["C5", "E5", "G5", "C6"]);
["C5", "E5", "G5"].forEach((n) => add(b, { at: 0.4, dur: 0.75, f: freq(n), gain: 0.12, decay: 3, harmonics: BELL }));
save("victoire-moyenne", b);

b = track(1.8);
arpeggio(b, ["G4", "C5", "E5", "G5", "C6", "E6"], { step: 0.07 });
["C4", "G4", "C5", "E5", "G5"].forEach((n) => add(b, { at: 0.45, dur: 1.3, f: freq(n), gain: 0.12, decay: 2, harmonics: BELL }));
save("victoire-grande", b);

b = track(2.8);
[["C4", "E4", "G4", "C5"], ["F4", "A4", "C5", "F5"], ["G4", "B4", "D5", "G5"], ["C5", "E5", "G5", "C6"]].forEach((chord, i) =>
  chord.forEach((n) =>
    add(b, { at: i * 0.32, dur: i === 3 ? 1.8 : 0.32, f: freq(n), gain: 0.11, attack: 0.02, decay: i === 3 ? 1.5 : 2, harmonics: [1, 0.6, 0.4, 0.25, 0.15] })
  )
);
arpeggio(b, ["C6", "E6", "G6", "C7"], { at: 0.96, step: 0.06, gain: 0.12 });
save("victoire-legendaire", b);

// Musique de fond : quatre accords de jazz calme en boucle (Cmaj7, Am7, Dm7, G7), 4 mesures de 4 s.
const BAR = 4;
const CHORDS = [
  ["C3", "E4", "G4", "B4", "D5"],
  ["A2", "C4", "E4", "G4", "B4"],
  ["D3", "F4", "A4", "C5", "E5"],
  ["G2", "F4", "A4", "B4", "D5"],
];
b = track(BAR * CHORDS.length);
CHORDS.forEach((chord, bar) => {
  const at = bar * BAR;
  const [bass, ...voices] = chord;
  // Basse sur les temps 1 et 3, accord "piano électrique" deux fois par mesure.
  [0, 2].forEach((beat) => add(b, { at: at + beat, dur: 1.9, f: freq(bass), gain: 0.22, decay: 1.2, harmonics: [1, 0.3] }));
  [0, 2.5].forEach((beat) =>
    voices.forEach((n) => add(b, { at: at + beat, dur: 1.45, f: freq(n), gain: 0.05, attack: 0.01, decay: 1.4, harmonics: [1, 0.25, 0.05] }))
  );
  // Charleston très léger sur chaque temps.
  for (let beat = 0; beat < BAR; beat++) noise(b, { at: at + beat + 0.5, dur: 0.06, gain: 0.03, decay: 60, bright: 0.95 });
});
save("musique", b);
