"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { io, type Socket } from "socket.io-client";
import { LogOut, Plus, RefreshCw, Users } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { SOCKET_EVENTS } from "@/lib/socket/events";
import { MAX_PLAYERS } from "@/lib/poker/constants";
import type { PlayerSummary } from "@/lib/types/api";
import type { TableSummary } from "@/lib/types/game";

const DIACRITICS_PATTERN = /[̀-ͯ]/g;

function slugify(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(DIACRITICS_PATTERN, "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 40) // limite du serveur
    .replace(/^-+|-+$/g, "");
}

export default function LobbyPage() {
  const router = useRouter();
  const [tables, setTables] = useState<TableSummary[]>([]);
  const [newTableName, setNewTableName] = useState("");
  const [summary, setSummary] = useState<PlayerSummary | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    fetch("/api/player/summary")
      .then((res) => res.json())
      .then((body) => {
        if (body.success) setSummary(body.data);
        else router.push("/login");
      })
      .catch(() => router.push("/login"));
  }, [router]);

  useEffect(() => {
    const socket = io({ withCredentials: true });
    socketRef.current = socket;

    socket.on("connect", () => {
      setIsConnected(true);
      socket.emit(SOCKET_EVENTS.LIST_TABLES);
    });
    socket.on("disconnect", () => setIsConnected(false));
    socket.on(SOCKET_EVENTS.TABLES_UPDATE, (list: TableSummary[]) => setTables(list));

    return () => {
      socket.disconnect();
    };
  }, []);

  function refresh() {
    socketRef.current?.emit(SOCKET_EVENTS.LIST_TABLES);
  }

  function joinTable(tableId: string) {
    router.push(`/game/${tableId}`);
  }

  function createTable(e: React.FormEvent) {
    e.preventDefault();
    const slug = slugify(newTableName);
    if (!slug) return;
    router.push(`/game/${slug}`);
  }

  const canPay = summary !== null && summary.chips >= summary.buyIn;

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 font-sans selection:bg-emerald-500/30">
      <nav className="flex justify-between items-center max-w-[1000px] mx-auto w-full px-6 pt-10 pb-6">
        <h1 className="text-xl md:text-2xl font-black tracking-tighter uppercase italic text-transparent bg-clip-text bg-gradient-to-r from-white to-zinc-500">
          Lobby
        </h1>
        <button
          onClick={() => router.push("/profile")}
          className="flex items-center gap-2 px-4 py-2 bg-zinc-900/80 border border-white/5 rounded-full text-xs font-bold uppercase tracking-wider text-zinc-400 hover:text-white hover:bg-zinc-800 transition-all"
        >
          <LogOut size={14} className="rotate-180" />
          Profil
        </button>
      </nav>

      <div className="max-w-[1000px] mx-auto w-full px-6 pb-16 flex flex-col gap-6">
        {summary && (
          <p className="text-sm text-zinc-400 px-1">
            Ton solde : <span className="font-mono text-emerald-400">{summary.chips.toLocaleString("fr-FR")}</span> jetons.
            Une partie coûte {summary.buyIn.toLocaleString("fr-FR")}, prélevés au lancement.
            {!canPay && (
              <>
                {" "}
                <Link href="/recharge" className="text-amber-400 underline underline-offset-4 hover:text-amber-300">
                  Recharger ma mise
                </Link>
              </>
            )}
          </p>
        )}

        <GlassCard>
          <form onSubmit={createTable} className="flex flex-col md:flex-row gap-3">
            <input
              type="text"
              value={newTableName}
              onChange={(e) => setNewTableName(e.target.value)}
              placeholder="Nom de la table (ex: Soirée du vendredi)"
              className="flex-1 bg-zinc-950/50 border border-white/10 text-white text-sm rounded-xl px-4 py-3 focus:outline-none focus:border-emerald-500/50 placeholder-zinc-600"
            />
            <button
              type="submit"
              disabled={!canPay}
              className="flex items-center justify-center gap-2 px-6 py-3 bg-emerald-600/90 hover:bg-emerald-500 disabled:opacity-40 disabled:pointer-events-none text-white text-xs font-bold uppercase tracking-widest rounded-xl transition-all"
            >
              <Plus size={16} />
              Créer &amp; Rejoindre
            </button>
          </form>
        </GlassCard>

        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-bold uppercase tracking-widest text-zinc-500">
            Tables ouvertes {isConnected ? "" : "(connexion...)"}
          </h2>
          <button
            onClick={refresh}
            className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-emerald-400 transition-colors uppercase tracking-widest font-bold"
          >
            <RefreshCw size={12} />
            Rafraîchir
          </button>
        </div>

        {tables.length === 0 && (
          <GlassCard className="text-center text-zinc-500 text-sm py-12">
            Aucune table ouverte pour l&apos;instant. Crée-en une pour commencer.
          </GlassCard>
        )}

        <div className="flex flex-col gap-3">
          {tables.map((t) => (
            <GlassCard key={t.id} className="flex items-center justify-between !p-4 md:!p-5">
              <div>
                <p className="font-bold text-white text-sm">{t.id}</p>
                <p className="text-xs text-zinc-500 uppercase tracking-widest mt-1">
                  {t.stage === "lobby" ? "Salle d'attente" : "Partie en cours"}
                </p>
              </div>
              <div className="flex items-center gap-6">
                <div className="flex items-center gap-2 text-zinc-400 text-sm">
                  <Users size={14} />
                  {t.playerCount}/{MAX_PLAYERS}
                </div>
                <button
                  onClick={() => joinTable(t.id)}
                  disabled={!t.isSeated && (t.stage !== "lobby" || !canPay || t.playerCount >= MAX_PLAYERS)}
                  className="px-5 py-2.5 bg-emerald-600/90 hover:bg-emerald-500 disabled:opacity-40 disabled:pointer-events-none text-white text-xs font-bold uppercase tracking-widest rounded-full transition-all"
                >
                  {t.isSeated ? "Revenir" : "Rejoindre"}
                </button>
              </div>
            </GlassCard>
          ))}
        </div>
      </div>
    </main>
  );
}
