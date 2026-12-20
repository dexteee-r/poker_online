import { HAND_GUIDE } from "@/lib/poker/hand-guide";
import { HAND_LABELS } from "@/lib/poker/hand-labels";
import { MiniCard } from "./MiniCard";

/** Aide-mémoire : les combinaisons et leur puissance. */
export function HandGuide() {
  return (
    <>
      <p className="text-sm text-zinc-400">
        Ta main est la meilleure combinaison de 5 cartes parmi tes 2 cartes et les 5 cartes communes. De la plus forte à
        la plus faible :
      </p>

      <ol className="mt-2 divide-y divide-white/5">
        {HAND_GUIDE.map(({ rank, power, description, example, keyCards }) => (
          <li key={rank} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <div>
              <h3 className="flex items-center gap-3 font-bold text-white">
                {HAND_LABELS[rank]}
                <span role="img" aria-label={`Puissance ${power} sur 10`} className="flex gap-0.5">
                  {Array.from({ length: 10 }, (_, i) => (
                    <span key={i} className={`h-3 w-1 rounded-full ${i < power ? "bg-emerald-400" : "bg-white/10"}`} />
                  ))}
                </span>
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
