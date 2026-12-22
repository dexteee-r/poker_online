import { MAX_CHIPS_PER_STACK, toChipStacks, type ChipValue } from "@/lib/poker/chips";

// Couleurs habituelles des casinos, pour reconnaître une valeur d'un coup d'œil.
const CHIP_COLORS: Record<ChipValue, string> = {
  1000: "bg-amber-400 border-amber-200",
  500: "bg-violet-600 border-violet-300",
  100: "bg-sky-600 border-sky-200",
  25: "bg-emerald-600 border-emerald-200",
  5: "bg-rose-600 border-rose-200",
  1: "bg-zinc-100 border-zinc-400",
};

/** Mise posée sur la table : une pile par valeur de jeton, et le montant. */
export function ChipStack({ amount, label }: { amount: number; label?: string }) {
  if (amount <= 0) return null;
  const stacks = toChipStacks(amount);
  return (
    <div className="flex items-center gap-1.5" aria-label={`${label ?? "Mise"} : ${amount.toLocaleString("fr-FR")} jetons`}>
      <div aria-hidden className="flex items-end gap-0.5">
        {stacks.map(({ value, count }) => (
          <div key={value} className="flex flex-col-reverse">
            {Array.from({ length: Math.min(count, MAX_CHIPS_PER_STACK) }, (_, i) => (
              <span
                key={i}
                className={`block h-1.5 w-4 rounded-full border border-dashed shadow-[0_1px_0_rgba(0,0,0,0.6)] ${CHIP_COLORS[value]} ${i > 0 ? "-mt-0.5" : ""}`}
              />
            ))}
          </div>
        ))}
      </div>
      <span className="font-mono text-[11px] font-bold text-amber-200">{amount.toLocaleString("fr-FR")}</span>
    </div>
  );
}
