import { afterEach, describe, expect, it, vi } from "vitest";
import { isVideoFailed, markVideoFailed, preloadVideos } from "../video-store";
import type { FxConfig } from "../fx-config";

afterEach(() => vi.unstubAllGlobals());

const config = (...srcs: string[]): FxConfig => ({
  sounds: {},
  voices: {},
  animations: Object.fromEntries(srcs.map((src, i) => [i === 0 ? "flush" : "full_house", { src, kind: "video" }])),
});

describe("préchargement des vidéos", () => {
  it("télécharge chaque vidéo une seule fois", async () => {
    const fetch = vi.fn(async () => new Response("video"));
    vi.stubGlobal("fetch", fetch);
    preloadVideos(config("/fx/a.mp4", "/fx/b.mp4"));
    preloadVideos(config("/fx/a.mp4"));
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(isVideoFailed("/fx/a.mp4")).toBe(false);
  });

  it("une vidéo introuvable ou un réseau coupé : on reviendra aux confettis", async () => {
    vi.stubGlobal("fetch", vi.fn(async (src: string) => (src.includes("absente") ? new Response("", { status: 404 }) : Promise.reject(new Error("réseau")))));
    preloadVideos(config("/fx/absente.mp4", "/fx/coupee.mp4"));
    await vi.waitFor(() => expect(isVideoFailed("/fx/absente.mp4") && isVideoFailed("/fx/coupee.mp4")).toBe(true));
  });

  it("une erreur de lecture compte aussi", () => {
    markVideoFailed("/fx/abimee.mp4");
    expect(isVideoFailed("/fx/abimee.mp4")).toBe(true);
  });
});
