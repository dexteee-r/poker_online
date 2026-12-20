import Link from "next/link";
import { GlassCard } from "@/components/ui/GlassCard";
import type { JoinRejection } from "@/lib/types/game";

const CONTENT: Record<JoinRejection, { title: string; text: string; href: string; action: string }> = {
  in_progress: {
    title: "Partie déjà lancée",
    text: "On ne peut pas entrer en cours de partie. Attends la prochaine, ou crée une autre table.",
    href: "/lobby",
    action: "Retour au Lobby",
  },
  table_full: {
    title: "Table complète",
    text: "Les 6 places sont prises. Choisis une autre table, ou crée la tienne.",
    href: "/lobby",
    action: "Retour au Lobby",
  },
  invalid_name: {
    title: "Nom de table invalide",
    text: "Un nom de table contient au plus 40 lettres, chiffres ou tirets. Passe par le Lobby pour en créer une.",
    href: "/lobby",
    action: "Retour au Lobby",
  },
  insufficient_chips: {
    title: "Solde insuffisant",
    text: "La partie a démarré sans toi : ton solde ne couvre pas la mise.",
    href: "/recharge",
    action: "Recharger ma mise",
  },
};

export function JoinRejected({ reason }: { reason: JoinRejection }) {
  const { title, text, href, action } = CONTENT[reason];
  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 font-sans flex items-center justify-center p-6">
      <GlassCard className="w-full max-w-md">
        <h1 className="text-xl font-black text-white">{title}</h1>
        <p className="text-sm text-zinc-400 mt-2 mb-6">{text}</p>
        <Link href={href} className="relative block text-center py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-bold text-white transition-colors">
          {action}
        </Link>
      </GlassCard>
    </main>
  );
}
