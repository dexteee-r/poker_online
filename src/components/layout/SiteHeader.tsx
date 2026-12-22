"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Coins, LogOut, Menu, X } from "lucide-react";
import { Brand } from "./Brand";
import { ACCOUNT_CHANGED_EVENT, initialOf, isActiveLink, navLinks } from "@/lib/navigation";
import type { AuthUser } from "@/lib/types/api";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400";

/**
 * Barre du haut de toutes les pages hors partie : le nom du site, les liens (la page courante
 * soulignée), le solde, le joueur et la déconnexion. Sur téléphone, les liens passent dans un menu.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  // undefined : en cours de lecture ; null : visiteur non connecté.
  const [user, setUser] = useState<AuthUser | null | undefined>(undefined);
  const [menuOpen, setMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  // Le compte est relu à chaque page, et quand une page signale un changement (recharge, pseudo).
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/auth/me")
        .then((res) => (res.ok ? res.json() : null))
        .then((body) => alive && setUser(body?.success ? body.data : null))
        .catch(() => alive && setUser(null));
    load();
    window.addEventListener(ACCOUNT_CHANGED_EVENT, load);
    return () => {
      alive = false;
      window.removeEventListener(ACCOUNT_CHANGED_EVENT, load);
    };
  }, [pathname]);

  // Échap ou un clic hors de la barre referme le menu du téléphone.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    const onPointer = (e: PointerEvent) => !headerRef.current?.contains(e.target as Node) && setMenuOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [menuOpen]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setMenuOpen(false);
    router.push("/");
    router.refresh();
  }

  const links = navLinks(user ?? null);
  const chips = user?.chips.toLocaleString("fr-FR");

  return (
    <header ref={headerRef} className="sticky top-0 z-40 border-b border-white/5 bg-zinc-950/85 backdrop-blur-xl">
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-emerald-600 focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white"
      >
        Aller au contenu
      </a>
      <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-6 px-4 md:px-6">
        <Brand href={user ? "/lobby" : "/"} />

        <nav aria-label="Navigation principale" className="hidden h-full md:block">
          <ul className="flex h-full items-center gap-1">
            {user !== undefined &&
              links.map(({ href, label }) => {
                const active = isActiveLink(pathname, href);
                return (
                  <li key={href} className="relative flex h-full items-center">
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${FOCUS} ${
                        active ? "text-white" : "text-zinc-400 hover:bg-white/5 hover:text-white"
                      }`}
                    >
                      {label}
                    </Link>
                    {active && <span aria-hidden className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-emerald-400" />}
                  </li>
                );
              })}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {user === undefined && <span aria-hidden className="h-8 w-28 animate-pulse rounded-full bg-white/5" />}

          {user === null && (
            <Link
              href="/login"
              className={`rounded-full bg-emerald-600 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-emerald-500 ${FOCUS}`}
            >
              Se connecter
            </Link>
          )}

          {user && (
            <>
              <Link
                href="/recharge"
                title="Ton solde de jetons"
                className={`flex items-center gap-1.5 rounded-full border border-amber-400/20 bg-amber-400/10 px-3 py-1.5 font-mono text-sm font-bold text-amber-200 transition-colors hover:bg-amber-400/20 ${FOCUS}`}
              >
                <Coins size={14} aria-hidden />
                <span className="sr-only">Solde : </span>
                {chips}
              </Link>
              <Link
                href="/profile"
                className={`hidden items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm text-zinc-300 transition-colors hover:bg-white/5 hover:text-white md:flex ${FOCUS}`}
              >
                <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500/20 text-xs font-bold text-emerald-300 ring-1 ring-emerald-400/30">
                  {initialOf(user.name)}
                </span>
                <span className="max-w-[120px] truncate font-medium">{user.name}</span>
              </Link>
              <button
                onClick={logout}
                aria-label="Se déconnecter"
                title="Se déconnecter"
                className={`hidden h-9 w-9 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-rose-500/10 hover:text-rose-400 md:flex ${FOCUS}`}
              >
                <LogOut size={16} aria-hidden />
              </button>
            </>
          )}

          {user !== undefined && (
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              aria-expanded={menuOpen}
              aria-controls="menu-mobile"
              aria-label={menuOpen ? "Fermer le menu" : "Ouvrir le menu"}
              className={`flex h-10 w-10 items-center justify-center rounded-lg text-zinc-300 hover:bg-white/5 md:hidden ${FOCUS}`}
            >
              {menuOpen ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
            </button>
          )}
        </div>
      </div>

      {menuOpen && (
        <nav id="menu-mobile" aria-label="Navigation principale" className="border-t border-white/5 bg-zinc-950/95 px-4 pb-4 md:hidden">
          {user && (
            <p className="flex items-center gap-3 border-b border-white/5 py-3 text-sm text-zinc-300">
              <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/20 text-xs font-bold text-emerald-300 ring-1 ring-emerald-400/30">
                {initialOf(user.name)}
              </span>
              {user.name}
            </p>
          )}
          <ul className="flex flex-col py-2">
            {links.map(({ href, label }) => {
              const active = isActiveLink(pathname, href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={() => setMenuOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-12 items-center rounded-lg px-3 text-base ${FOCUS} ${
                      active ? "bg-emerald-500/10 font-bold text-emerald-300" : "text-zinc-300 hover:bg-white/5"
                    }`}
                  >
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
          {user && (
            <button
              onClick={logout}
              className={`flex min-h-12 w-full items-center gap-2 rounded-lg px-3 text-base text-rose-400 hover:bg-rose-500/10 ${FOCUS}`}
            >
              <LogOut size={18} aria-hidden /> Se déconnecter
            </button>
          )}
        </nav>
      )}
    </header>
  );
}
