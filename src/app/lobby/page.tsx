"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CURRENT_VERSION } from "@/lib/changelog";
import { useRouter } from "next/navigation";
import { io, type Socket } from "socket.io-client";
import { LogOut, Plus, RefreshCw, Users } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { SOCKET_EVENTS } from "@/lib/socket/events";
import {
  BLIND_OPTIONS,
  BUY_IN_OPTIONS,
  DEFAULT_TABLE_SETTINGS,
  isCompatible,
  SEAT_OPTIONS,
  settingsToQuery,
  TURN_SECONDS_OPTIONS,
  type TableSettings,
} from "@/lib/poker/table-settings";
import type { PlayerSummary } from "@/lib/types/api";
import type { TableSummary } from "@/lib/types/game";

const SELECT =
  "w-full bg-zinc-950/50 border border-white/10 text-white text-sm rounded-xl px-3 py-2.5 focus:outline-none focus:border-emerald-500/50";

const fmt = (n: number) => n.toLocaleString("fr-FR");

/** Résumé des réglages d'une table, en une ligne. */
function describeSettings(s: TableSettings): string {
  return `Blinds ${s.smallBlind}/${s.bigBlind} · mise ${fmt(s.buyIn)} · ${s.turnSeconds} s par tour`;
}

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
  const [settings, setSettings] = useState<TableSettings>(DEFAULT_TABLE_SETTINGS);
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
    router.push(`/game/${slug}?${settingsToQuery(settings)}`);
  }

  function chooseBlinds(index: number) {
    const blinds = BLIND_OPTIONS[index];
    // Une mise trop petite pour ces blinds passe à la plus petite qui convient.
    const buyIn = isCompatible(settings.buyIn, blinds.bigBlind)
      ? settings.buyIn
      : (BUY_IN_OPTIONS.find((b) => isCompatible(b, blinds.bigBlind)) ?? settings.buyIn);
    setSettings({ ...settings, ...blinds, buyIn });
  }

  const canAfford = (buyIn: number) => summary !== null && summary.chips >= buyIn;
  const canPay = canAfford(settings.buyIn);

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 font-sans selection:bg-emerald-500/30">
      <nav className="flex justify-between items-center max-w-[1000px] mx-auto w-full px-6 pt-10 pb-6">
        <h1 className="text-xl md:text-2xl font-black tracking-tighter uppercase italic text-transparent bg-clip-text bg-gradient-to-r from-white to-zinc-500">
          Lobby
        </h1>
        <div className="flex items-center gap-2">
        <Link
          href="/nouveautes"
          title="Nouveautés de cette version"
          className="px-3 py-2 bg-zinc-900/80 border border-white/5 rounded-full font-mono text-xs font-bold text-emerald-400/80 hover:text-emerald-300 hover:bg-zinc-800 transition-all"
        >
          v{CURRENT_VERSION}
        </Link>
        <button
          onClick={() => router.push("/profile")}
          className="flex items-center gap-2 px-4 py-2 bg-zinc-900/80 border border-white/5 rounded-full text-xs font-bold uppercase tracking-wider text-zinc-400 hover:text-white hover:bg-zinc-800 transition-all"
        >
          <LogOut size={14} className="rotate-180" />
          Profil
        </button>
        </div>
      </nav>

      <div className="max-w-[1000px] mx-auto w-full px-6 pb-16 flex flex-col gap-6">
        {summary && (
          <p className="text-sm text-zinc-400 px-1">
            Ton solde : <span className="font-mono text-emerald-400">{summary.chips.toLocaleString("fr-FR")}</span> jetons.
            La mise de chaque table est prélevée au lancement de la partie.
            {!canAfford(Math.min(...BUY_IN_OPTIONS)) && (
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
          <form onSubmit={createTable} className="flex flex-col gap-4">
            <div className="flex flex-col md:flex-row gap-3">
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
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs text-zinc-400">
              <label className="flex flex-col gap-1.5">
                Blinds
                <select
                  className={SELECT}
                  value={BLIND_OPTIONS.findIndex((b) => b.bigBlind === settings.bigBlind)}
                  onChange={(e) => chooseBlinds(Number(e.target.value))}
                >
                  {BLIND_OPTIONS.map((b, i) => (
                    <option key={b.bigBlind} value={i}>{b.smallBlind}/{b.bigBlind}</option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                Places
                <select
                  className={SELECT}
                  value={settings.maxPlayers}
                  onChange={(e) => setSettings({ ...settings, maxPlayers: Number(e.target.value) })}
                >
                  {SEAT_OPTIONS.map((n) => <option key={n} value={n}>{n} joueurs</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                Mise de départ
                <select
                  className={SELECT}
                  value={settings.buyIn}
                  onChange={(e) => setSettings({ ...settings, buyIn: Number(e.target.value) })}
                >
                  {BUY_IN_OPTIONS.map((b) => (
                    <option key={b} value={b} disabled={!isCompatible(b, settings.bigBlind)}>
                      {fmt(b)} jetons
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                Temps par tour
                <select
                  className={SELECT}
                  value={settings.turnSeconds}
                  onChange={(e) => setSettings({ ...settings, turnSeconds: Number(e.target.value) })}
                >
                  {TURN_SECONDS_OPTIONS.map((s) => <option key={s} value={s}>{s} secondes</option>)}
                </select>
              </label>
            </div>
            {summary && !canPay && (
              <p className="text-xs text-amber-400">Ton solde ne couvre pas une mise de {fmt(settings.buyIn)} jetons.</p>
            )}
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
                <p className="text-xs text-zinc-400 mt-1">{describeSettings(t.settings)}</p>
              </div>
              <div className="flex items-center gap-6">
                <div className="flex items-center gap-2 text-zinc-400 text-sm">
                  <Users size={14} />
                  {t.playerCount}/{t.settings.maxPlayers}
                </div>
                <button
                  onClick={() => joinTable(t.id)}
                  disabled={!t.isSeated && (t.stage !== "lobby" || !canAfford(t.settings.buyIn) || t.playerCount >= t.settings.maxPlayers)}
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
