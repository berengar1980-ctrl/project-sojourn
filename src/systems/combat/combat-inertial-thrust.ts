import { isUncrewedDrone } from '../../core/security-drone';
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
import { combatFlightAuthority } from './combat-power-service';
import { EDGE_PADDING, DEFAULT_TURN_RATE, DEFAULT_ACCELERATION } from './strategic-combat-geometry';

// Visual-only observation of the last physical command; never a save or physics owner.
const tractorAnchors = new WeakMap<MutableCombatant, ShipManeuverAnchor>();

export function clearCombatTractorAnchor(ship: MutableCombatant): void {
  tractorAnchors.delete(ship);
}

export function combatTractorAnchor(ship: MutableCombatant): ShipManeuverAnchor | undefined {
  return tractorAnchors.get(ship);
}

export function combatManeuver(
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

export function combatFlightPerformance(
  combatant: MutableCombatant,
  arena: StrategicCombatArenaOptions,
  tractorLocked: boolean
) {
  return {
    combatSpeed: Math.max(65, combatant.setup.combatSpeed ?? 120),
    turnRateRadiansPerSecond: Math.max(
      0.25,
      combatant.setup.turnRateRadiansPerSecond ?? DEFAULT_TURN_RATE
    ),
    accelerationMetersPerSecond2: Math.max(
      12,
      combatant.setup.accelerationMetersPerSecond2 ?? DEFAULT_ACCELERATION
    ),
    authority: combatFlightAuthority(combatant),
    maneuver: combatManeuver(combatant, arena, tractorLocked),
    omnidirectional: isUncrewedDrone(combatant.setup.id, combatant.setup.shipId),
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
  rcsStrafe?: CombatPoint,
  travelDirection?: CombatPoint
): void {
  clearCombatTractorAnchor(combatant);
  const padding = arena.useFieldBounds ? 0 : EDGE_PADDING;
  const omni = isUncrewedDrone(combatant.setup.id, combatant.setup.shipId);
  const fallbackDirection = {
    x: Math.cos(combatant.headingRadians + headingError),
    y: Math.sin(combatant.headingRadians + headingError),
  };
  const direction = travelDirection ?? rcsStrafe ?? fallbackDirection;
  applySteeredShipThrust(combatant, {
    headingError: omni ? 0 : headingError,
    referenceSpeed: baseSpeed,
    ...(omni
      ? { translation: direction, translationMultiplier: 1 }
      : rcsStrafe
        ? { translation: rcsStrafe }
        : {}),
    acceleration,
    deltaSeconds: dt,
    maneuver: combatManeuver(combatant, arena, tractorLocked),
    targetSpeed: baseSpeed * targetSpeedFactor,
    bounds: shipFlightBounds(arena.width, arena.height, padding),
  });
  if (targetSpeedFactor <= 0) clearCombatTractorAnchor(combatant);
}
