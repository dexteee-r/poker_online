/** Liens de la barre du haut, selon que le visiteur est connecté, et admin ou non. */
export interface NavLink {
  href: string;
  label: string;
}

export function navLinks(user: { role: string } | null): NavLink[] {
  if (!user) return [{ href: "/nouveautes", label: "Nouveautés" }];
  const links: NavLink[] = [
    { href: "/lobby", label: "Jouer" },
    { href: "/profile", label: "Profil" },
    { href: "/recharge", label: "Recharge" },
    { href: "/nouveautes", label: "Nouveautés" },
  ];
  if (user.role === "admin") links.push({ href: "/admin", label: "Admin" });
  return links;
}

/** Le lien de la page où l'on est (ou d'une de ses sous-pages) est mis en avant. */
export function isActiveLink(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Initiale affichée dans la pastille du joueur. */
export function initialOf(name: string): string {
  return [...name.trim()][0]?.toUpperCase() ?? "?";
}

/** Événement à lancer quand le solde ou le pseudo change, pour que la barre se mette à jour. */
export const ACCOUNT_CHANGED_EVENT = "compte-change";
