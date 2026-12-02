import type {
  MutableCombatant,
  StrategicCombatArenaOptions,
  CombatPoint,
} from './strategic-combat-types';
import {
  applySteeredShipThrust,
  shipFlightBounds,
  type ShipManeuverContext,
} from '../../core/ship-flight-physics';
import { EDGE_PADDING } from './strategic-combat-geometry';

function combatManeuver(
  ship: MutableCombatant,
  arena: StrategicCombatArenaOptions,
  tractorLocked = false
): ShipManeuverContext {
  return {
    boostActive: ship.boostActive === true,
    boostRampSeconds: ship.boostRampSeconds ?? 0,
    tractorLocked,
    tractorAvailable: ship.subsystems.tractor > 0 && ship.powerFault !== 'total',
    tractorRangeMeters: ship.setup.tractorRangeMeters ?? 0,
    anchors: arena.asteroids ?? [],
  };
}

export function applyInertialThrust(
  combatant: MutableCombatant,
  headingError: number,
  targetSpeedFactor: number,
  baseSpeed: number,
  acceleration: number,
  tractorLocked: boolean,
  dt: number,
  arena: StrategicCombatArenaOptions,
  rcsStrafe?: CombatPoint
): void {
  const padding = arena.useFieldBounds ? 0 : EDGE_PADDING;
  applySteeredShipThrust(combatant, {
    headingError,
    referenceSpeed: baseSpeed,
    ...(rcsStrafe ? { translation: rcsStrafe } : {}),
    acceleration,
    deltaSeconds: dt,
    maneuver: combatManeuver(combatant, arena, tractorLocked),
    targetSpeed: baseSpeed * targetSpeedFactor,
    bounds: shipFlightBounds(arena.width, arena.height, padding),
  });
}
