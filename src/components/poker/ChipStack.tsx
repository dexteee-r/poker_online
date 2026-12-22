"use client";

import type { CSSProperties } from "react";
import { CHIP_COLORS, MAX_CHIPS_PER_STACK, toChipStacks, type ChipValue } from "@/lib/poker/chips";
import { useCountUp } from "@/hooks/useCountUp";

/** Style d'un jeton : ses couleurs, et le délai de sa chute pour l'effet de cascade. */
export function chipStyle(value: ChipValue, delayMs = 0): CSSProperties {
  const { chip, stripe } = CHIP_COLORS[value];
  return { "--chip": chip, "--stripe": stripe, "--d": `${delayMs}ms` } as CSSProperties;
}

/**
 * Mise posée sur la table : une pile par valeur de jeton, et le montant. Les jetons déjà posés
 * restent en place ; seuls ceux qui arrivent tombent sur la pile, l'un après l'autre.
 */
export function ChipStack({ amount, label }: { amount: number; label?: string }) {
  const shown = useCountUp(amount);
  if (amount <= 0) return null;
  let order = 0;
  return (
    <div className="flex items-center gap-1.5" aria-label={`${label ?? "Mise"} : ${amount.toLocaleString("fr-FR")} jetons`}>
      <div aria-hidden className="relative flex items-end gap-1 pb-0.5">
        {toChipStacks(amount).map(({ value, count }) => (
          <div key={value} className="fx-chip-stack flex flex-col-reverse">
            {Array.from({ length: Math.min(count, MAX_CHIPS_PER_STACK) }, (_, i) => (
              <span key={i} className="fx-chip fx-chip-drop" style={chipStyle(value, order++ * 55)} />
            ))}
          </div>
        ))}
        {/* La clé change avec la mise : le reflet repasse à chaque relance. */}
        <span key={amount} className="fx-chip-shine" />
      </div>
      <span className="rounded-full bg-black/55 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-amber-200 ring-1 ring-amber-300/30 shadow-[0_0_12px_rgba(251,191,36,0.15)]">
        {shown.toLocaleString("fr-FR")}
      </span>
    </div>
  );
}
