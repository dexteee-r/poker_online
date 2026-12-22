import { describe, expect, it } from "vitest";
import { parseFxConfig } from "../fx-config";
import { announcement, pickFrenchVoice } from "../voice";

const v = (name: string, lang: string) => ({ name, lang });

describe("voix qui annonce la combinaison", () => {
  it("préfère une voix française féminine", () => {
    const voices = [v("Microsoft David - English", "en-US"), v("Thomas", "fr-FR"), v("Amélie", "fr-CA"), v("Audrey", "fr-FR")];
    expect(pickFrenchVoice(voices)?.name).toBe("Audrey"); // féminine, et de France plutôt que du Canada
    expect(pickFrenchVoice([v("Microsoft Hortense Desktop", "fr-FR"), v("Microsoft Paul", "fr-FR")])?.name).toBe(
      "Microsoft Hortense Desktop"
    );
    expect(pickFrenchVoice([v("Microsoft Paul", "fr-FR"), v("Google français", "fr_FR")])?.name).toBe("Google français");
    // Une voix au nom inconnu passe après une voix féminine connue, même placée avant.
    expect(pickFrenchVoice([v("Voix 3", "fr-FR"), v("Microsoft Julie - French (France)", "fr-FR")])?.name).toContain("Julie");
  });

  it("une voix française inconnue plutôt qu'une voix d'homme", () => {
    expect(pickFrenchVoice([v("Thomas", "fr-FR"), v("Voix 3", "fr-FR")])?.name).toBe("Voix 3");
    expect(pickFrenchVoice([v("Thomas", "fr-FR")])?.name).toBe("Thomas"); // seule voix française
  });

  it("aucune voix française : pas d'annonce", () => {
    expect(pickFrenchVoice([v("Samantha", "en-US"), v("Anna", "de-DE")])).toBeNull();
    expect(pickFrenchVoice([])).toBeNull();
  });

  it("dit juste le nom de la combinaison", () => {
    expect(announcement("royal_flush")).toBe("Quinte flush royale");
    expect(announcement("two_pair")).toBe("Deux paires");
  });

  it("fx.json : un enregistrement par combinaison, les autres entrées ignorées", () => {
    const config = parseFxConfig({
      voix: { flush: "voix/couleur.mp3", one_pair: "voix/paire.mp4", full_house: "https://x.com/a.mp3", tapis: "voix/t.mp3" },
    });
    expect(config.voices).toEqual({ flush: "/fx/voix/couleur.mp3" });
  });
});
