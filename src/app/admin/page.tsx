"use client";

import { useState } from "react";
import {
  Server, Terminal, KeyRound,
  AlertOctagon, Cpu, Loader2, Copy, Check,
} from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";

export default function AdminConsolePage() {
  const [inviteToken, setInviteToken] = useState("VIP-XXXX-XXXX");
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  async function handleGenerateKey() {
    setGenerating(true);
    setError("");
    try {
      const res = await fetch("/api/admin/invite", { method: "POST" });
      const data = await res.json();
      if (data.success) {
        setInviteToken(data.data.token);
      } else {
        setError(data.error || "Erreur inconnue");
      }
    } catch (e) {
      setError("Erreur serveur: " + (e instanceof Error ? e.message : "inconnue"));
    } finally {
      setGenerating(false);
    }
  }

  async function handleCopy() {
    if (inviteToken === "VIP-XXXX-XXXX") return;
    await navigator.clipboard.writeText(inviteToken);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="min-h-screen bg-[#050505] text-zinc-100 font-sans selection:bg-rose-500/30 relative overflow-x-hidden flex flex-col items-center pt-16 px-4 pb-12">
      {/* Background Danger Glow */}
      <div className="fixed top-[-20%] left-1/2 -translate-x-1/2 w-[1200px] h-[800px] bg-rose-900/10 blur-[150px] rounded-full pointer-events-none z-0" />

      <main className="relative z-10 w-full max-w-[1400px] pt-8">
        {/* Header */}
        <div className="mb-12 border-b border-rose-500/20 pb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-rose-500/10 border border-rose-500/30 rounded-full text-[10px] font-mono text-rose-500 uppercase tracking-widest mb-4 shadow-[0_0_15px_rgba(225,29,72,0.1)]">
            <AlertOctagon size={12} /> Root Privilege Active
          </div>
          <h1 className="text-4xl md:text-5xl font-black tracking-tighter uppercase text-white mb-2 drop-shadow-lg">Command Center</h1>
          <p className="text-sm font-mono text-zinc-500 uppercase tracking-widest flex items-center gap-2">
            <Server size={14} /> Server: The Underground Suite
          </p>
        </div>

        {/* Bento Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Token Generator */}
          <GlassCard variant="danger" className="lg:col-span-6 flex flex-col justify-between shadow-2xl">
            <div>
              <div className="flex items-center gap-2 mb-6">
                <KeyRound className="text-amber-500" size={20} />
                <h2 className="text-sm font-bold uppercase tracking-widest text-white">Invite Generator</h2>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed mb-6">
                G&eacute;n&eacute;rateur de jeton d&apos;acc&egrave;s cryptographique. Indispensable pour l&apos;onboarding s&eacute;curis&eacute; d&apos;un nouvel agent dans le r&eacute;seau.
              </p>
              <div
                className="bg-zinc-950 border border-white/5 rounded-xl p-4 mb-4 text-center cursor-pointer hover:border-amber-500/30 transition-colors flex items-center justify-center gap-2"
                onClick={handleCopy}
              >
                <span className="font-mono text-lg text-amber-500/80 select-all">{inviteToken}</span>
                {inviteToken !== "VIP-XXXX-XXXX" && (
                  copied ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} className="text-zinc-600" />
                )}
              </div>
              {error && (
                <p className="text-xs text-rose-400 text-center mt-2">{error}</p>
              )}
            </div>
            <button
              onClick={handleGenerateKey}
              disabled={generating}
              className="w-full py-3.5 bg-amber-500/10 hover:bg-amber-500/20 disabled:opacity-50 border border-amber-500/30 text-amber-500 rounded-xl text-xs font-bold uppercase tracking-widest transition-all flex items-center justify-center gap-2 active:scale-95"
            >
              {generating ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <><Terminal size={14} /> Generate New Key</>
              )}
            </button>
          </GlassCard>

          {/* Ledger Controller */}
          <GlassCard variant="danger" className="lg:col-span-6 flex flex-col justify-between shadow-2xl">
            <div>
              <div className="flex items-center gap-2 mb-6">
                <Cpu className="text-blue-500" size={20} />
                <h2 className="text-sm font-bold uppercase tracking-widest text-white">Ledger Controller</h2>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed mb-6">
                Module Root de cr&eacute;ation (Mint) ou destruction (Burn) des jetons virtuels {"\u20AE"}.
              </p>
              <div className="space-y-3 mb-6">
                <input type="text" placeholder="Target Username / ID" className="w-full bg-zinc-950 border border-white/10 text-white text-xs rounded-lg px-4 py-3.5 focus:border-blue-500/50 outline-none font-mono transition-colors" />
                <input type="number" placeholder="Amount (&#x20AE;)" className="w-full bg-zinc-950 border border-white/10 text-white text-xs rounded-lg px-4 py-3.5 focus:border-blue-500/50 outline-none font-mono transition-colors" />
              </div>
            </div>
            <div className="flex gap-3">
              <button className="flex-1 py-3.5 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-400 rounded-xl text-xs font-bold uppercase tracking-widest transition-all active:scale-95">
                Mint (+)
              </button>
              <button className="flex-1 py-3.5 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-400 rounded-xl text-xs font-bold uppercase tracking-widest transition-all active:scale-95">
                Burn (-)
              </button>
            </div>
          </GlassCard>
        </div>
      </main>
    </div>
  );
}
