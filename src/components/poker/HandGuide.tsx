import { HAND_GUIDE } from "@/lib/poker/hand-guide";
import { HAND_LABELS } from "@/lib/poker/hand-labels";
import type { HandRank } from "@/lib/types/game";
import { MiniCard } from "./MiniCard";

interface HandGuideProps {
  /** Version courte pour la colonne de la table : sans les explications. */
  compact?: boolean;
  /** Combinaison que le joueur tient en ce moment, mise en avant. */
  current?: HandRank | null;
}

function PowerBar({ power }: { power: number }) {
  return (
    <span role="img" aria-label={`Puissance ${power} sur 10`} className="flex gap-0.5">
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} className={`h-3 w-1 rounded-full ${i < power ? "bg-emerald-400" : "bg-white/10"}`} />
      ))}
    </span>
  );
}

/** Aide-mémoire : les combinaisons et leur puissance. */
export function HandGuide({ compact = false, current = null }: HandGuideProps) {
  if (compact) {
    // Une ligne par combinaison : la colonne est trop étroite pour les cartes d'exemple.
    return (
      <ol className="flex flex-col">
        {HAND_GUIDE.map(({ rank, power }) => {
          const isCurrent = rank === current;
          return (
            <li
              key={rank}
              aria-current={isCurrent || undefined}
              className={`flex items-center justify-between gap-2 rounded-md px-2 py-[3px] ${isCurrent ? "bg-emerald-500/15 ring-1 ring-emerald-500/50" : ""}`}
            >
              <span className={`truncate text-xs ${isCurrent ? "font-bold text-emerald-300" : "text-zinc-300"}`}>
                {HAND_LABELS[rank]}
                {isCurrent && <span className="sr-only"> (ta main)</span>}
              </span>
              <PowerBar power={power} />
            </li>
          );
        })}
      </ol>
    );
  }

  return (
    <>
      <p className="text-sm text-zinc-400">
        Ta main est la meilleure combinaison de 5 cartes parmi tes 2 cartes et les 5 cartes communes. De la plus forte à
        la plus faible :
      </p>

      <ol className="mt-2 divide-y divide-white/5">
        {HAND_GUIDE.map(({ rank, power, description, example, keyCards }) => (
          <li
            key={rank}
            aria-current={rank === current || undefined}
            className={`flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6 ${rank === current ? "bg-emerald-500/10 -mx-2 px-2 rounded-lg" : ""}`}
          >
            <div>
              <h3 className="flex items-center gap-3 font-bold text-white">
                {HAND_LABELS[rank]}
                <PowerBar power={power} />
                {rank === current && <span className="text-xs font-normal text-emerald-400">ta main</span>}
              </h3>
              <p className="mt-0.5 text-sm text-zinc-400">{description}</p>
            </div>
            <div className="flex flex-shrink-0 gap-1">
              {example.map((card, i) => <MiniCard key={card.rank + card.suit} card={card} dimmed={i >= keyCards} />)}
            </div>
          </li>
        ))}
      </ol>

      <p className="mt-2 rounded-xl bg-white/5 px-4 py-3 text-sm text-zinc-300">
        À combinaison égale, les cartes les plus hautes gagnent : une paire de rois bat une paire de 10. Si tout est égal,
        le pot est partagé. Les couleurs ♠ ♥ ♦ ♣ ont toutes la même valeur.
      </p>
    </>
  );
}
