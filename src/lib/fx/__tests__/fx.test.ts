import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseFxConfig, pickAnimation, SOUND_NAMES } from "../fx-config";
import { DEFAULT_FX_SETTINGS, parseFxSettings } from "../fx-settings";
import { allInPlayers, newHandEvents, soundsForEvents, winningRank, winTier } from "../game-events";
import type { HandEvent, HandEvaluation, HandResult } from "../../types/game";

describe("fichier fx.json", () => {
  it("le fichier livré décrit tous les sons, et chacun existe", () => {
    const publicDir = path.resolve("public");
    const raw = JSON.parse(fs.readFileSync(path.join(publicDir, "fx", "fx.json"), "utf8"));
    const { sounds } = parseFxConfig(raw);
    expect(Object.keys(sounds).sort()).toEqual([...SOUND_NAMES].sort());
    for (const src of Object.values(sounds)) expect(fs.existsSync(path.join(publicDir, decodeURI(src!)))).toBe(true);
  });

  it("les vidéos de victoire déclarées existent, en MP4 H.264 sans son, de moins de 1,5 Mo", () => {
    const publicDir = path.resolve("public");
    const raw = JSON.parse(fs.readFileSync(path.join(publicDir, "fx", "fx.json"), "utf8"));
    const { animations } = parseFxConfig(raw);
    const declared = Object.entries(animations);
    expect(declared.length).toBeGreaterThan(0);
    for (const [name, animation] of declared) {
      const file = path.join(publicDir, decodeURI(animation!.src));
      expect(fs.existsSync(file), name).toBe(true);
      expect(animation!.kind).toBe("video");
      const bytes = fs.readFileSync(file);
      expect(bytes.length, name).toBeLessThan(1.5 * 1024 * 1024);
      expect(bytes.includes("avc1"), `${name} en H.264`).toBe(true);
      expect(bytes.includes("soun"), `${name} sans piste son`).toBe(false);
    }
    // Les dix combinaisons ont leur vidéo validée.
    expect(Object.keys(animations).filter((n) => n !== "victoire" && n !== "tapis" && n !== "tour")).toHaveLength(10);
  });

  it("reconnaît une vidéo, une image animée, et l'encode pour l'adresse", () => {
    const { animations, sounds } = parseFxConfig({
      sons: { tour: "mes sons/ding.mp3" },
      animations: { royal_flush: "royale.webm", tapis: "anim/tapis.gif", victoire: null },
    });
    expect(sounds.tour).toBe("/fx/mes%20sons/ding.mp3");
    expect(animations.royal_flush).toEqual({ src: "/fx/royale.webm", kind: "video" });
    expect(animations.tapis).toEqual({ src: "/fx/anim/tapis.gif", kind: "image" });
    expect(animations.victoire).toBeUndefined();
  });

  it.each([
    ["autre site", "https://pirate.com/son.mp3"],
    ["remontée de dossier", "../../.env.mp3"],
    ["mauvaise extension", "script.js"],
    ["pas du texte", 42],
  ])("ignore un son invalide : %s", (_label, file) => {
    expect(parseFxConfig({ sons: { tour: file } }).sounds.tour).toBeUndefined();
  });

  it("fichier absent ou abîmé : aucun effet personnalisé, le jeu continue", () => {
    expect(parseFxConfig(null)).toEqual({ sounds: {}, voices: {}, animations: {} });
    expect(parseFxConfig({ sons: "oui" })).toEqual({ sounds: {}, voices: {}, animations: {} });
  });
});

describe("choix de l'animation de victoire", () => {
  const config = parseFxConfig({ animations: { flush: "v/flush.mp4", victoire: "v/bravo.mp4" } });
  const normal = { reducedMotion: false, failed: () => false };

  it("la vidéo de la combinaison, sinon celle de toutes les victoires", () => {
    expect(pickAnimation(config, "flush", "victoire", normal)?.src).toBe("/fx/v/flush.mp4");
    expect(pickAnimation(config, "two_pair", "victoire", normal)?.src).toBe("/fx/v/bravo.mp4");
    expect(pickAnimation(config, "two_pair", undefined, normal)).toBeNull();
    expect(pickAnimation(null, "flush", "victoire", normal)).toBeNull(); // fx.json pas encore lu
  });

  it("animations réduites par le système : aucune vidéo", () => {
    expect(pickAnimation(config, "flush", "victoire", { ...normal, reducedMotion: true })).toBeNull();
  });

  it("vidéo qui n'a pas pu se charger : effet par défaut", () => {
    expect(pickAnimation(config, "flush", "victoire", { ...normal, failed: (src) => src.includes("flush") })).toBeNull();
  });
});

describe("réglages du son", () => {
  it("par défaut : sons allumés, musique coupée", () => {
    expect(parseFxSettings(null)).toEqual(DEFAULT_FX_SETTINGS);
    expect(DEFAULT_FX_SETTINGS).toMatchObject({ soundOn: true, musicOn: false });
  });

  it("relit les réglages enregistrés", () => {
    const saved = { soundOn: false, volume: 0.2, musicOn: true, musicVolume: 0.9 };
    expect(parseFxSettings(JSON.stringify(saved))).toEqual(saved);
  });

  it("borne les volumes et complète un texte abîmé", () => {
    expect(parseFxSettings('{"volume": 7, "musicVolume": -1}')).toMatchObject({ volume: 1, musicVolume: 0 });
    expect(parseFxSettings('{"soundOn": "non"}').soundOn).toBe(true);
    expect(parseFxSettings("{abîmé")).toEqual(DEFAULT_FX_SETTINGS);
  });
});

describe("événements de la partie", () => {
  const blinds: HandEvent[] = [
    { type: "blind", playerId: "a", amount: 10 },
    { type: "blind", playerId: "b", amount: 20 },
  ];

  it("ne rend que les nouvelles lignes de la même main", () => {
    const next: HandEvent[] = [...blinds, { type: "call", playerId: "a", amount: 10, allIn: false }];
    expect(newHandEvents(blinds, next)).toEqual([next[2]]);
    expect(newHandEvents(next, next)).toEqual([]);
  });

  it("une nouvelle main rend tout son historique", () => {
    const ended: HandEvent[] = [...blinds, { type: "fold", playerId: "a" }, { type: "win", playerId: "b", amount: 30 }];
    const fresh: HandEvent[] = [{ type: "blind", playerId: "b", amount: 10 }, { type: "blind", playerId: "a", amount: 20 }];
    expect(newHandEvents(ended, fresh)).toEqual(fresh);
    // Même longueur ou plus, mais une autre première ligne : c'est aussi une nouvelle main.
    const longer: HandEvent[] = [...fresh, { type: "call", playerId: "b", amount: 10, allIn: false }, { type: "check", playerId: "a" }];
    expect(newHandEvents(ended, longer)).toEqual(longer);
  });

  it("un tapis remplace le bruit des jetons ; une rue fait le bruit des cartes", () => {
    expect(soundsForEvents([{ type: "raise", playerId: "a", amount: 1000, allIn: true }])).toEqual(["tapis"]);
    expect(soundsForEvents([{ type: "call", playerId: "a", amount: 20, allIn: false }])).toEqual(["jeton"]);
    expect(soundsForEvents([{ type: "street", phase: "flop", cards: [] }])).toEqual(["carte"]);
    expect(soundsForEvents([{ type: "fold", playerId: "a" }, { type: "check", playerId: "b" }])).toEqual([]);
    expect(allInPlayers([{ type: "call", playerId: "z", amount: 5, allIn: true }])).toEqual(["z"]);
  });

  const hand = (rank: HandEvaluation["rank"], rankValue: number): HandEvaluation => ({ rank, rankValue, bestCards: [], kickers: [], description: "" });

  it("la fête suit la meilleure combinaison gagnante", () => {
    const split: HandResult = {
      winners: [
        { playerId: "a", hand: hand("two_pair", 3), amountWon: 50 },
        { playerId: "b", hand: hand("full_house", 7), amountWon: 50 },
      ],
      revealedHands: [],
    };
    expect(winningRank(split)).toBe("full_house");
    expect(winningRank({ winners: [{ playerId: "a", amountWon: 30 }], revealedHands: [] })).toBeNull();
    expect(winTier(null)).toBe("petite");
    const ranks = ["high_card", "one_pair", "two_pair", "three_of_a_kind", "straight", "flush", "full_house", "four_of_a_kind", "straight_flush", "royal_flush"] as const;
    expect(ranks.map(winTier)).toEqual([
      "petite", "petite", "moyenne", "moyenne", "moyenne", "grande", "grande", "legendaire", "legendaire", "legendaire",
    ]);
  });
});
