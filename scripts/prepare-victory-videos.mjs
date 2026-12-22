// Prépare les vidéos de victoire de la mascotte pour le site, sans toucher aux originaux.
//
//   node scripts/prepare-victory-videos.mjs "<dossier des vidéos sources>" [straight full_house ...]
//
// Sans nom après le dossier, toutes les vidéos sont refaites ; sinon, seulement celles nommées.
//
// Pour chaque combinaison : extrait de 3 s, carré pris au centre (la mascotte reste entière et
// grande sur téléphone), 720x720, H.264, sans son, moins de 1,5 Mo. Résultat dans
// public/fx/victoires/<combinaison>.mp4. Il faut ffmpeg dans le PATH.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// Nom du fichier source (sans "_kling3_v1.mp4") -> nom attendu par fx.json
const NAMES = {
  hauteur: "high_card",
  paire: "one_pair",
  double_paire: "two_pair",
  brelan: "three_of_a_kind",
  suite: "straight",
  couleur: "flush",
  full: "full_house",
  carre: "four_of_a_kind",
  quinte_flush: "straight_flush",
  quinte_flush_royale: "royal_flush",
};
const START = 1.6; // secondes : on passe l'entrée en scène, le moment fort reste dedans
const DURATION = 3;
const MAX_BYTES = 1.5 * 1024 * 1024;

const sourceDir = process.argv[2];
if (!sourceDir || !fs.existsSync(sourceDir)) {
  console.error('Usage : node scripts/prepare-victory-videos.mjs "<dossier des vidéos sources>"');
  process.exit(1);
}
const only = process.argv.slice(3);
const outDir = path.resolve("public/fx/victoires");
fs.mkdirSync(outDir, { recursive: true });

function encode(input, output, crf) {
  const args = [
    "-v", "error", "-y",
    "-ss", String(START), "-t", String(DURATION), "-i", input,
    "-vf", "crop=ih:ih,scale=720:720:flags=lanczos,format=yuv420p",
    "-an", "-c:v", "libx264", "-profile:v", "high", "-preset", "slow", "-crf", String(crf),
    "-maxrate", "3.6M", "-bufsize", "7M", "-movflags", "+faststart",
    output,
  ];
  const run = spawnSync("ffmpeg", args, { encoding: "utf8" });
  if (run.status !== 0) throw new Error(`ffmpeg a échoué pour ${input} : ${run.stderr}`);
  return fs.statSync(output).size;
}

for (const file of fs.readdirSync(sourceDir).filter((f) => f.endsWith(".mp4")).sort()) {
  const key = file.replace(/_kling3_v\d+\.mp4$/, "").replace(/\.mp4$/, "");
  const name = NAMES[key];
  if (!name) {
    console.log(`ignoré : ${file} (nom inconnu)`);
    continue;
  }
  if (only.length > 0 && !only.includes(name)) continue;
  const output = path.join(outDir, `${name}.mp4`);
  // On monte la compression jusqu'à passer sous la limite.
  let crf = 24;
  let size = encode(path.join(sourceDir, file), output, crf);
  while (size > MAX_BYTES && crf < 34) {
    crf += 2;
    size = encode(path.join(sourceDir, file), output, crf);
  }
  if (size > MAX_BYTES) throw new Error(`${name}.mp4 reste trop lourd (${size} octets)`);
  console.log(`${name}.mp4  ${(size / 1024).toFixed(0)} Ko  (crf ${crf})`);
}
