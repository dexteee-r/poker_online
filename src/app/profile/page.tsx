"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { User, Shield, Wallet, KeyRound, AlertTriangle, Coins, Crosshair, Loader2 } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { ACCOUNT_CHANGED_EVENT } from "@/lib/navigation";
import { NameEditor } from "@/components/profile/NameEditor";
import type { AuthUser, PlayerSummary } from "@/lib/types/api";

function OverviewGrid({ user, summary, onRenamed }: { user: AuthUser; summary: PlayerSummary | null; onRenamed: (name: string) => void }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
      {/* Identity */}
      <GlassCard className="md:col-span-4 flex flex-col justify-between min-h-[300px]">
        <div className="flex justify-between items-start">
          <div className="w-16 h-16 rounded-2xl bg-zinc-950 border border-white/10 flex items-center justify-center shadow-inner relative overflow-hidden">
            <div className="absolute inset-0 opacity-20 bg-[repeating-linear-gradient(0deg,transparent,transparent_2px,#10b981_2px,#10b981_4px)]" />
            <User size={28} className="text-zinc-300 relative z-10" />
          </div>
          <div className="px-3 py-1 bg-emerald-500/10 border border-emerald-500/20 rounded-full text-[9px] font-mono text-emerald-400 uppercase tracking-widest flex items-center gap-1.5">
            <Shield size={10} /> {user.role === "admin" ? "Admin - Root Access" : "Level 1 - Player"}
          </div>
        </div>

        <div className="mt-8">
          <NameEditor name={user.name} onRenamed={onRenamed} />
          <div className="text-xs font-mono text-zinc-500">{user.email}</div>
        </div>

        <div className="mt-6 pt-6 border-t border-white/5 flex justify-between items-center">
          <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-600">Role</span>
          <span className="text-xs font-mono text-zinc-400 bg-zinc-950 px-3 py-1.5 rounded-lg border border-white/5 uppercase">
            {user.role}
          </span>
        </div>
        {user.role === "admin" && (
          <Link
            href="/admin"
            className="mt-4 flex items-center justify-center gap-2 py-3 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 rounded-xl text-xs font-bold uppercase tracking-widest text-rose-400 transition-colors"
          >
            <KeyRound size={14} /> Invitations et jetons
          </Link>
        )}
      </GlassCard>

      {/* Bankroll */}
      <GlassCard className="md:col-span-8 flex flex-col justify-center relative min-h-[300px]">
        <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-600/10 blur-[100px] rounded-full pointer-events-none" />
        <div className="flex items-center gap-3 mb-4">
          <Wallet className="text-emerald-500" size={20} />
          <span className="text-xs font-bold uppercase tracking-widest text-zinc-400">Network Ledger</span>
        </div>
        <div className="text-6xl md:text-8xl font-mono text-transparent bg-clip-text bg-gradient-to-r from-white to-zinc-500 tracking-tighter drop-shadow-2xl mb-4">
          {"\u20AE"} {user.chips.toLocaleString()}
        </div>
        <Link
          href="/recharge"
          className="self-start relative inline-flex items-center gap-2 px-4 py-2 bg-zinc-950/80 rounded-lg border border-white/5 text-xs text-zinc-300 hover:text-white hover:border-amber-500/40 transition-colors"
        >
          <Coins size={14} className="text-amber-500" /> Recharge
        </Link>
      </GlassCard>

      {/* Bilan */}
      <GlassCard className="md:col-span-12">
        <div className="flex items-center gap-3 mb-8">
          <Crosshair className="text-rose-500" size={20} />
          <span className="text-xs font-bold uppercase tracking-widest text-zinc-400">Bilan des parties</span>
        </div>

        <div className="grid grid-cols-3 gap-6">
          {[
            { label: "Victoires", value: summary?.wins, color: "text-emerald-400" },
            { label: "Défaites", value: summary?.losses, color: "text-rose-400" },
            { label: "Recharges", value: summary?.recharges, color: "text-amber-400" },
          ].map(({ label, value, color }) => (
            <div key={label}>
              <div className="text-[10px] uppercase tracking-widest text-zinc-500 mb-1">{label}</div>
              <div className={`text-2xl font-mono ${color}`}>{value ?? "…"}</div>
            </div>
          ))}
        </div>

      </GlassCard>
    </div>
  );
}

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [summary, setSummary] = useState<PlayerSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setUser(data.data);
        } else {
          router.push("/login");
        }
      })
      .catch(() => router.push("/login"))
      .finally(() => setLoading(false));
    fetch("/api/player/summary")
      .then((res) => res.json())
      .then((data) => data.success && setSummary(data.data))
      .catch(() => {}); // le profil reste lisible sans le bilan
  }, [router]);

  if (loading || !user) {
    return (
      <>
        <SiteHeader />
        <div className="min-h-[calc(100vh-4rem)] bg-[#050505] flex items-center justify-center">
          <Loader2 size={32} className="text-emerald-500 animate-spin" aria-label="Chargement" />
        </div>
      </>
    );
  }

  return (
    <>
    <SiteHeader />
    <div className="min-h-screen bg-[#050505] text-zinc-100 font-sans selection:bg-emerald-500/30 relative overflow-hidden flex flex-col items-center">
      {/* Background */}
      <div className="fixed top-[-20%] left-1/2 -translate-x-1/2 w-[1200px] h-[800px] bg-emerald-900/10 blur-[150px] rounded-full pointer-events-none z-0" />


      <main id="contenu" className="relative z-10 w-full max-w-[1200px] pt-8 pb-16 px-6">
        <h1 className="mb-6 text-2xl md:text-3xl font-black tracking-tight text-white">Profil</h1>
        <OverviewGrid
          user={user}
          summary={summary}
          onRenamed={(name) => {
            setUser({ ...user, name });
            window.dispatchEvent(new Event(ACCOUNT_CHANGED_EVENT)); // pseudo de la barre du haut
          }}
        />


        <div className="mt-8 bg-zinc-900/30 border border-blue-500/20 rounded-2xl p-4 flex items-start md:items-center gap-4 max-w-3xl mx-auto">
          <AlertTriangle size={18} className="text-blue-500 flex-shrink-0 mt-0.5 md:mt-0" />
          <p className="text-[10px] text-zinc-500 leading-relaxed font-mono uppercase tracking-wider">
            Disclaimer: {"\u20AE"} values represent internal network state only. The Underground Suite does not process fiat currency. Private agreements apply offline.
          </p>
        </div>
      </main>
    </div>
    </>
  );
}
