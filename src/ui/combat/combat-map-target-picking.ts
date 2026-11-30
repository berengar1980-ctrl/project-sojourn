export interface CombatShipPicker {
  pickShip(x: number, y: number): string | null;
}

/** Pick native combatants first, then visible field traffic; never target the player ship itself. */
export function pickCombatMapNpcTarget(
  picker: CombatShipPicker | null,
  playerShipId: string | null,
  x: number,
  y: number,
  pickFieldNpc: () => string | null
): string | null {
  const combatTarget = picker?.pickShip(x, y) ?? null;
  if (combatTarget !== null) return combatTarget === playerShipId ? null : combatTarget;
  return pickFieldNpc();
}
