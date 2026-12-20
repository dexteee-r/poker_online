"use client";

import { useState } from "react";
import { Cpu } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";

const INPUT =
  "w-full bg-zinc-950 border border-white/10 text-white text-xs rounded-lg px-4 py-3.5 focus:border-blue-500/50 outline-none font-mono transition-colors";
const BUTTON =
  "flex-1 py-3.5 border rounded-xl text-xs font-bold uppercase tracking-widest transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed";

export function ChipsForm() {
  const [target, setTarget] = useState("");
  const [amount, setAmount] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);

  const value = Number(amount);
  const canSubmit = !pending && target.trim() !== "" && Number.isSafeInteger(value) && value > 0;

  async function submit(sign: 1 | -1) {
    setPending(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/chips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target, amount: sign * value }),
      });
      const body = await res.json();
      if (body.success) {
        const { name, chips } = body.data;
        const done = `${value.toLocaleString("fr-FR")} jetons ${sign > 0 ? "ajoutés" : "retirés"}`;
        setMessage({ text: `${done}. Solde de ${name} : ${chips.toLocaleString("fr-FR")}.`, isError: false });
        setAmount(""); // évite de refaire la même opération par erreur
      } else {
        setMessage({ text: body.error, isError: true });
      }
    } catch {
      setMessage({ text: "Réponse du serveur non reçue. Vérifie le solde avant de recommencer.", isError: true });
    } finally {
      setPending(false);
    }
  }

  return (
    <GlassCard variant="danger" className="lg:col-span-6 flex flex-col justify-between shadow-2xl">
      <div>
        <div className="flex items-center gap-2 mb-6">
          <Cpu className="text-blue-500" size={20} />
          <h2 className="text-sm font-bold uppercase tracking-widest text-white">Ledger Controller</h2>
        </div>
        <p className="text-xs text-zinc-400 leading-relaxed mb-6">
          Ajoute (Mint) ou retire (Burn) des jetons virtuels {"\u20AE"} sur le solde d&apos;un joueur. Les jetons déjà
          misés à une table ne changent pas.
        </p>
        <div className="space-y-3 mb-4">
          <input
            type="text"
            aria-label="Email ou nom du joueur"
            placeholder="Email ou nom du joueur"
            autoComplete="off"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className={INPUT}
          />
          <input
            type="number"
            min={1}
            step={1}
            aria-label="Nombre de jetons"
            placeholder={"Nombre de jetons (\u20AE)"}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={INPUT}
          />
        </div>
        <p role="status" className={`min-h-8 mb-2 text-xs ${message?.isError ? "text-rose-400" : "text-emerald-400"}`}>
          {message?.text}
        </p>
      </div>
      <div className="flex gap-3">
        <button
          onClick={() => submit(1)}
          disabled={!canSubmit}
          className={`${BUTTON} bg-blue-500/10 hover:bg-blue-500/20 border-blue-500/30 text-blue-400`}
        >
          Mint (+)
        </button>
        <button
          onClick={() => submit(-1)}
          disabled={!canSubmit}
          className={`${BUTTON} bg-rose-500/10 hover:bg-rose-500/20 border-rose-500/30 text-rose-400`}
        >
          Burn (-)
        </button>
      </div>
    </GlassCard>
  );
}
