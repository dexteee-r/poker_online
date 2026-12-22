import { describe, expect, it } from "vitest";
import { initialOf, isActiveLink, navLinks } from "../navigation";

describe("barre de navigation", () => {
  it("visiteur : seulement les nouveautés", () => {
    expect(navLinks(null).map((l) => l.href)).toEqual(["/nouveautes"]);
  });

  it("joueur : jouer, profil, recharge, nouveautés, sans l'admin", () => {
    expect(navLinks({ role: "player" }).map((l) => l.label)).toEqual(["Jouer", "Profil", "Recharge", "Nouveautés"]);
  });

  it("admin : le lien admin en plus", () => {
    expect(navLinks({ role: "admin" }).at(-1)).toEqual({ href: "/admin", label: "Admin" });
  });

  it("page active : la page et ses sous-pages, pas un nom qui commence pareil", () => {
    expect(isActiveLink("/lobby", "/lobby")).toBe(true);
    expect(isActiveLink("/admin/codes", "/admin")).toBe(true);
    expect(isActiveLink("/profile", "/lobby")).toBe(false);
    expect(isActiveLink("/lobbyx", "/lobby")).toBe(false);
  });

  it("initiale du pseudo", () => {
    expect(initialOf("  mo")).toBe("M");
    expect(initialOf("élodie")).toBe("É");
    expect(initialOf("")).toBe("?");
  });
});
