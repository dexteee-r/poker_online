"use client";

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

interface DialogProps {
  title: string;
  notice?: string; // rappel affiché en haut, ex : « C'est à toi de jouer. »
  onClose: () => void;
  children: React.ReactNode;
}

/** Fenêtre au-dessus de la page, fond semi-transparent. Échap, la croix ou un clic à côté la ferment. */
export function Dialog({ title, notice, onClose, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="m-auto w-[min(94vw,40rem)] max-h-[85dvh] overflow-hidden rounded-3xl border border-white/10 bg-zinc-900/90 text-zinc-100 shadow-2xl backdrop-blur-xl backdrop:bg-black/60"
    >
      <div className="flex max-h-[85dvh] flex-col">
        <header className="flex items-center gap-4 border-b border-white/5 px-5 py-4">
          <h2 id={titleId} className="text-lg font-bold text-white">{title}</h2>
          {notice && <p role="status" className="text-sm font-bold text-emerald-400">{notice}</p>}
          <button
            onClick={onClose}
            aria-label="Fermer"
            className="ml-auto rounded-full p-2 text-zinc-400 transition-colors hover:bg-white/5 hover:text-white"
          >
            <X size={18} />
          </button>
        </header>
        <div className="custom-scrollbar overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </dialog>
  );
}
