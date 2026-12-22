import Link from "next/link";

const BRAND_CLASS =
  "text-lg md:text-xl font-black tracking-tighter uppercase italic text-transparent bg-clip-text bg-gradient-to-r from-white to-zinc-400 whitespace-nowrap pr-1"; // pr-1 : sans elle, l'italique rogne le dernier R

/** Nom du site. Un lien vers l'accueil, sauf en pleine partie (on quitte la table avec « Quitter »). */
export function Brand({ href }: { href?: string }) {
  if (!href) return <span className={BRAND_CLASS}>The High Roller</span>;
  return (
    <Link href={href} className={`${BRAND_CLASS} rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-400`}>
      The High Roller
    </Link>
  );
}
