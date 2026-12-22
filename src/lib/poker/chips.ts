/** Valeurs des jetons posés sur la table, de la plus grosse à la plus petite. */
export const CHIP_VALUES = [1000, 500, 100, 25, 5, 1] as const;
export type ChipValue = (typeof CHIP_VALUES)[number];

/** Couleurs habituelles des casinos, pour reconnaître une valeur d'un coup d'œil : jeton et inserts. */
export const CHIP_COLORS: Record<ChipValue, { chip: string; stripe: string }> = {
  1000: { chip: "#d4a017", stripe: "#fff7d6" },
  500: { chip: "#6d28d9", stripe: "#ede9fe" },
  100: { chip: "#18181b", stripe: "#e4e4e7" },
  25: { chip: "#047857", stripe: "#ecfdf5" },
  5: { chip: "#be123c", stripe: "#ffe4e6" },
  1: { chip: "#e4e4e7", stripe: "#3f3f46" },
};

/** Au-delà, une pile ne grandit plus à l'écran : elle tiendrait sur toute la table. */
export const MAX_CHIPS_PER_STACK = 5;

/** Une pile par valeur de jeton, de la plus grosse à la plus petite, pour représenter une mise. */
export function toChipStacks(amount: number): { value: ChipValue; count: number }[] {
  const stacks: { value: ChipValue; count: number }[] = [];
  let rest = Math.max(0, Math.floor(amount));
  for (const value of CHIP_VALUES) {
    const count = Math.floor(rest / value);
    if (count > 0) stacks.push({ value, count });
    rest -= count * value;
  }
  return stacks;
}

/** Les jetons d'une mise, un par un, de la plus grosse valeur à la plus petite, au plus `max`. */
export function chipsFor(amount: number, max: number): ChipValue[] {
  return toChipStacks(amount)
    .flatMap(({ value, count }) => Array<ChipValue>(count).fill(value))
    .slice(0, max);
}
