import { LogIn, LogOut } from "lucide-react";
import type { DisplayedNotice } from "@/lib/socket/seat-notices";

/** WS-4 : bulles « X a rejoint / quitté la table », lues aussi par les lecteurs d'écran. */
export function SeatNotices({ notices }: { notices: DisplayedNotice[] }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed left-1/2 top-20 z-40 flex -translate-x-1/2 flex-col items-center gap-2"
    >
      {notices.map((n) => (
        <p
          key={n.key}
          className="fx-notice flex items-center gap-2 rounded-full border border-white/10 bg-zinc-900/95 px-4 py-2 text-xs font-semibold text-zinc-200 shadow-lg shadow-black/40"
        >
          {n.kind === "joined" ? (
            <LogIn size={14} aria-hidden className="text-emerald-400" />
          ) : (
            <LogOut size={14} aria-hidden className="text-rose-400" />
          )}
          {n.text}
        </p>
      ))}
    </div>
  );
}
