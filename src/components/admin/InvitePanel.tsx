"use client";

import { useEffect, useState } from "react";
import { Check, Copy, KeyRound, Loader2, Terminal } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import type { Invite } from "@/lib/types/api";

const formatExpiry = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

export function InvitePanel() {
  const [invites, setInvites] = useState<Invite[] | null>(null);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/invite")
      .then((res) => res.json())
      .then((body) => (body.success ? setInvites(body.data) : setError(body.error)))
      .catch(() => setError("Impossible de charger les codes."));
  }, []);

  async function handleGenerate() {
    setGenerating(true);
    setError("");
    try {
      const res = await fetch("/api/admin/invite", { method: "POST" });
      const body = await res.json();
      if (body.success) setInvites((current) => [body.data, ...(current ?? [])]);
      else setError(body.error);
    } catch {
      setError("Réponse du serveur non reçue. Recharge la page pour voir si le code a été créé.");
    } finally {
      setGenerating(false);
    }
  }

  async function handleCopy(token: string) {
    try {
      await navigator.clipboard.writeText(token);
      setCopied(token);
      setError("");
    } catch {
      setError("Copie impossible : sélectionne le code à la main.");
    }
  }

  return (
    <GlassCard variant="danger" className="lg:col-span-6 flex flex-col justify-between shadow-2xl">
      <div>
        <div className="flex items-center gap-2 mb-6">
          <KeyRound className="text-amber-500" size={20} />
          <h2 className="text-sm font-bold uppercase tracking-widest text-white">Codes d&apos;invitation</h2>
        </div>
        <p className="text-xs text-zinc-400 leading-relaxed mb-6">
          Un code par ami : il crée un seul compte et expire après 7 jours. Les codes utilisés ou expirés disparaissent
          de la liste.
        </p>

        {error && (
          <p role="alert" className="text-xs text-rose-400 mb-4">
            {error}
          </p>
        )}

        {invites?.length === 0 && <p className="text-xs text-zinc-500 mb-4">Aucun code en attente.</p>}
        {invites && invites.length > 0 && (
          <ul aria-label="Codes encore valables" className="space-y-2 mb-4 max-h-64 overflow-y-auto">
            {invites.map(({ token, expiresAt }) => (
              <li
                key={token}
                className="flex items-center justify-between gap-3 bg-zinc-950 border border-white/5 rounded-xl pl-4 pr-2 py-2"
              >
                <div>
                  <div className="font-mono text-sm text-amber-500 select-all">{token}</div>
                  <div className="text-[10px] text-zinc-500">Expire le {formatExpiry(expiresAt)}</div>
                </div>
                <button
                  onClick={() => handleCopy(token)}
                  aria-label={`Copier ${token}`}
                  className="p-2.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 transition-colors"
                >
                  {copied === token ? <Check size={16} className="text-emerald-500" /> : <Copy size={16} />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <button
        onClick={handleGenerate}
        disabled={generating}
        className="w-full py-3.5 bg-amber-500/10 hover:bg-amber-500/20 disabled:opacity-50 border border-amber-500/30 text-amber-500 rounded-xl text-xs font-bold uppercase tracking-widest transition-all flex items-center justify-center gap-2 active:scale-95"
      >
        {generating ? (
          <Loader2 size={14} className="animate-spin" />
        ) : (
          <>
            <Terminal size={14} /> Créer un code
          </>
        )}
      </button>
    </GlassCard>
  );
}
