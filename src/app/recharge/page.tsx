"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Coins, Loader2 } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { ACCOUNT_CHANGED_EVENT } from "@/lib/navigation";
import { GlassCard } from "@/components/ui/GlassCard";
import type { PlayerSummary } from "@/lib/types/api";

const format = (n: number) => n.toLocaleString("fr-FR");

/** Section Recharge : se refaire une mise une fois sa partie terminée. */
export default function RechargePage() {
  const router = useRouter();
  const [summary, setSummary] = useState<PlayerSummary | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/player/summary")
      .then((res) => res.json())
      .then((body) => (body.success ? setSummary(body.data) : router.push("/login")))
      .catch(() => setMessage({ ok: false, text: "Impossible de lire ton solde. Recharge la page." }));
  }, [router]);

  async function recharge() {
    setIsPending(true);
    setMessage(null);
    try {
      const body = await fetch("/api/player/recharge", { method: "POST" }).then((res) => res.json());
      if (body.data) setSummary(body.data);
      if (body.success) window.dispatchEvent(new Event(ACCOUNT_CHANGED_EVENT)); // solde de la barre du haut
      setMessage(
        body.success ? { ok: true, text: "Mise rechargée, tu peux rejouer." } : { ok: false, text: body.error }
      );
    } catch {
      setMessage({ ok: false, text: "Le serveur ne répond pas, réessaie." });
    } finally {
      setIsPending(false);
    }
  }

  return (
    <>
    <SiteHeader />
    <main id="contenu" className="min-h-[calc(100vh-4rem)] bg-zinc-950 text-zinc-100 font-sans flex items-center justify-center p-6">
      <div className="w-full max-w-md flex flex-col gap-4">
        <GlassCard>
          <h1 className="flex items-center gap-3 text-2xl font-black text-white">
            <Coins size={24} className="text-amber-400" /> Recharge
          </h1>

          {summary ? (
            <>
              <p className="mt-6 text-sm text-zinc-400">Ton solde</p>
              <p className="text-5xl font-mono text-white">{format(summary.chips)}</p>
              <p className="mt-4 text-sm text-zinc-400">
                {summary.inGame
                  ? "Ta partie n'est pas terminée. Tu pourras recharger quand il y aura un gagnant."
                  : summary.canRecharge
                    ? `Il te faut ${format(summary.buyIn)} jetons pour jouer. Une recharge en ajoute ${format(summary.rechargeAmount)}.`
                    : `Tu as de quoi payer la mise de ${format(summary.buyIn)} jetons, pas besoin de recharger.`}
              </p>

              <button
                onClick={recharge}
                disabled={!summary.canRecharge || isPending}
                className="relative mt-6 w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-40 disabled:pointer-events-none text-sm font-bold text-white transition-colors"
              >
                {isPending ? <Loader2 size={16} className="animate-spin" /> : <Coins size={16} />}
                Ajouter {format(summary.rechargeAmount)} jetons
              </button>

              <dl className="mt-6 pt-6 border-t border-white/5 grid grid-cols-3 gap-4 text-center">
                {[
                  ["Victoires", summary.wins],
                  ["Défaites", summary.losses],
                  ["Recharges", summary.recharges],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs text-zinc-500">{label}</dt>
                    <dd className="text-xl font-mono text-white">{value}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : (
            !message && <p className="mt-6 text-sm text-zinc-500">Lecture de ton solde...</p>
          )}

          {message && (
            <p role="status" className={`mt-4 text-sm ${message.ok ? "text-emerald-400" : "text-rose-400"}`}>
              {message.text}
            </p>
          )}
        </GlassCard>
      </div>
    </main>
    </>
  );
}
