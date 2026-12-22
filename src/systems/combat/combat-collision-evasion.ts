import type { CombatPoint, MutableCombatant, StrategicCombatSide } from './strategic-combat-types';
import { normalize } from './strategic-combat-geometry';

/** Keep a consistent lateral clearance side when a pursuer blocks the exit path. */
export function escapeContactDetour(
  combatant: MutableCombatant,
  enemy: MutableCombatant,
  side: StrategicCombatSide,
  escapeDirection: CombatPoint
): CombatPoint | null {
  const dx = enemy.position.x - combatant.position.x;
  const dy = enemy.position.y - combatant.position.y;
  const ahead = dx * escapeDirection.x + dy * escapeDirection.y;
  const lateral = -escapeDirection.y * dx + escapeDirection.x * dy;
  const distance = Math.hypot(dx, dy);
  if (distance > 230 || ahead < -80 || ahead > 230 || Math.abs(lateral) > 160) {
    delete combatant.escapeAvoidanceSide;
    return null;
  }
  if (!combatant.escapeAvoidanceSide) {
    combatant.escapeAvoidanceSide =
      Math.abs(lateral) > 12 ? (lateral > 0 ? -1 : 1) : side === 'attacker' ? 1 : -1;
  }
  const dodge = combatant.escapeAvoidanceSide;
  return normalize(
    escapeDirection.x * 0.45 - escapeDirection.y * dodge,
    escapeDirection.y * 0.45 + escapeDirection.x * dodge
  );
}
