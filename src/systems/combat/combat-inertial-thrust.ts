import type {
  MutableCombatant,
  StrategicCombatArenaOptions,
  CombatPoint,
} from './strategic-combat-types';
import {
  applySteeredShipThrust,
  shipFlightBounds,
  type ShipManeuverContext,
  type ShipManeuverAnchor,
} from '../../core/ship-flight-physics';
import { EDGE_PADDING } from './strategic-combat-geometry';

// Visual-only observation of the last physical command; never a save or physics owner.
const tractorAnchors = new WeakMap<MutableCombatant, ShipManeuverAnchor>();

export function clearCombatTractorAnchor(ship: MutableCombatant): void {
  tractorAnchors.delete(ship);
}

export function combatTractorAnchor(ship: MutableCombatant): ShipManeuverAnchor | undefined {
  return tractorAnchors.get(ship);
}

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
    onTractorAnchor: (anchor) => tractorAnchors.set(ship, anchor),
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
  clearCombatTractorAnchor(combatant);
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
  if (targetSpeedFactor <= 0) clearCombatTractorAnchor(combatant);
}
