/** Valeurs des jetons posés sur la table, de la plus grosse à la plus petite. */
export const CHIP_VALUES = [1000, 500, 100, 25, 5, 1] as const;
export type ChipValue = (typeof CHIP_VALUES)[number];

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
