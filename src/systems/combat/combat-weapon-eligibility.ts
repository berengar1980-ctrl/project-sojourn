import type { ShipComponentDefinition } from '../../data/ships/ship-component-catalog';
import type { MutableCombatant, StrategicCombatArenaOptions } from './strategic-combat-types';
import { FIRE_CONTROL_LOOKAHEAD_SECONDS } from './combat-weapon-fire-control';
import { distance } from './strategic-combat-geometry';
import { canEngagePreferredSubsystem } from './combat-subsystem-targeting';
import { weaponInArc } from './combat-weapon-geometry';
import { hasClearCombatShot } from './combat-line-of-sight';

/** Shared, observational eligibility check; preserves the actual firing gate order. */
export function weaponCandidateBlockReason(
  source: MutableCombatant,
  target: MutableCombatant,
  component: ShipComponentDefinition,
  index: number,
  arena: StrategicCombatArenaOptions
):
  | 'no-weapon'
  | 'cooldown'
  | 'out-of-range'
  | 'subsystem'
  | 'outside-arc'
  | 'blocked-line-of-sight'
  | null {
  if (!component?.weapon) return 'no-weapon';
  if (!((source.cooldowns[index] ?? 0) <= FIRE_CONTROL_LOOKAHEAD_SECONDS)) return 'cooldown';
  if (!(distance(source.position, target.position) <= component.weapon.rangeMeters))
    return 'out-of-range';
  if (!canEngagePreferredSubsystem(source, target)) return 'subsystem';
  if (!weaponInArc(source, target.position, index, component.weapon)) return 'outside-arc';
  if (!hasClearCombatShot(source, target, index, arena)) return 'blocked-line-of-sight';
  return null;
}
