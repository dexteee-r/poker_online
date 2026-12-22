"use client";

import { useState } from "react";
import { Check, Pencil, X } from "lucide-react";
import { MAX_NAME_LENGTH } from "@/lib/auth/rename";

/** Pseudo du joueur, modifiable sur place. */
export function NameEditor({ name, onRenamed }: { name: string; onRenamed: (name: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function cancel() {
    setEditing(false);
    setDraft(name);
    setError(null);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/player/name", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: draft }),
      });
      const body = await res.json();
      if (!body.success) {
        setError(body.error ?? "Impossible de changer le pseudo.");
        return;
      }
      onRenamed(body.data.name);
      setEditing(false);
    } catch {
      setError("Impossible de joindre le serveur. Réessaie.");
    } finally {
      setPending(false);
    }
  }

  if (!editing) {
    return (
      <div className="flex items-center gap-3 mb-2">
        <h2 className="text-3xl font-black tracking-tighter uppercase text-white break-all">{name}</h2>
        <button
          onClick={() => {
            setDraft(name);
            setEditing(true);
          }}
          aria-label="Changer de pseudo"
          className="flex-shrink-0 p-2 rounded-lg text-zinc-500 hover:text-white hover:bg-white/5 transition-colors"
        >
          <Pencil size={16} />
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={save} className="mb-2">
      <div className="flex items-center gap-2">
        <input
          autoFocus
          value={draft}
          maxLength={MAX_NAME_LENGTH}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && cancel()}
          aria-label="Nouveau pseudo"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "name-error" : undefined}
          className="min-w-0 flex-1 bg-zinc-950/60 border border-white/10 rounded-xl px-3 py-2 text-lg font-bold text-white focus:outline-none focus:border-emerald-500/50"
        />
        <button type="submit" disabled={pending} aria-label="Enregistrer le pseudo" className="p-2 rounded-lg text-emerald-400 hover:bg-emerald-500/10 disabled:opacity-40">
          <Check size={18} />
        </button>
        <button type="button" onClick={cancel} aria-label="Annuler" className="p-2 rounded-lg text-zinc-500 hover:text-white hover:bg-white/5">
          <X size={18} />
        </button>
      </div>
      {error && <p id="name-error" role="alert" className="mt-2 text-xs text-rose-400">{error}</p>}
    </form>
  );
}
