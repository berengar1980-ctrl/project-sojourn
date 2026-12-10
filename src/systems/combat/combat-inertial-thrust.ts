import { isUncrewedDrone } from '../../core/security-drone';
import type {
  MutableCombatant,
  StrategicCombatArenaOptions,
  CombatPoint,
} from './strategic-combat-types';
import {
  applySteeredShipThrust,
  flightAngleDelta,
  previewFlightContact,
  shipFlightBounds,
  turnShipTowardHeading,
  type SteeredShipThrustCommand,
  type ShipManeuverContext,
  type ShipManeuverAnchor,
} from '../../core/ship-flight-physics';
import { EDGE_PADDING } from './strategic-combat-geometry';
import { ordinaryCombatNavigation, routeObstacles } from './combat-asteroid-routing';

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
  rcsStrafe?: CombatPoint,
  travelDirection?: CombatPoint
): void {
  clearCombatTractorAnchor(combatant);
  applySteeredShipThrust(
    combatant,
    combatVelocityCommand(
      combatant,
      headingError,
      targetSpeedFactor,
      baseSpeed,
      acceleration,
      tractorLocked,
      dt,
      arena,
      rcsStrafe,
      travelDirection
    )
  );
  if (targetSpeedFactor <= 0) clearCombatTractorAnchor(combatant);
}

function combatVelocityCommand(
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
): SteeredShipThrustCommand {
  const padding = arena.useFieldBounds ? 0 : EDGE_PADDING;
  const omni = isUncrewedDrone(combatant.setup.id, combatant.setup.shipId);
  const fallbackDirection = {
    x: Math.cos(combatant.headingRadians + headingError),
    y: Math.sin(combatant.headingRadians + headingError),
  };
  const direction = travelDirection ?? rcsStrafe ?? fallbackDirection;
  return {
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
  };
}

interface CombatPreviewOrder {
  readonly heading: CombatPoint;
  readonly speedFactor: number;
  readonly baseSpeed: number;
  readonly acceleration: number;
  readonly turnRate: number;
  readonly tractorLocked: boolean;
  readonly strafe?: CombatPoint;
}

/** One bounded forecast using the same actual thrust command and turn clamp. */
export function combatForecastSpeed(
  ship: MutableCombatant,
  arena: StrategicCombatArenaOptions,
  order: CombatPreviewOrder
): number {
  if (order.speedFactor <= 0 || !arena.asteroids?.length) return order.speedFactor;
  if (!ordinaryCombatNavigation(ship)) return order.speedFactor;
  const obstacles = routeObstacles(arena);
  const clearance = Math.max(
    25,
    ship.setup.shieldGeometry?.radiusX ?? 30,
    ship.setup.shieldGeometry?.radiusY ?? 30
  );
  const safe = (factor: number) =>
    !previewFlightContact(ship, obstacles, clearance, order.baseSpeed * 1.65, (trial, dt) => {
      const heading = Math.atan2(order.heading.y, order.heading.x);
      const error = flightAngleDelta(trial.headingRadians, heading);
      turnShipTowardHeading(trial, heading, order.turnRate, dt);
      const command = combatVelocityCommand(
        trial,
        error,
        factor,
        order.baseSpeed,
        order.acceleration,
        order.tractorLocked,
        dt,
        arena,
        order.strafe,
        order.heading
      );
      // Preview has no impact, RNG, tractor-anchor observer or live-state writes.
      const { onTractorAnchor: _observer, ...maneuver } = command.maneuver ?? {};
      applySteeredShipThrust(trial, { ...command, maneuver });
    });
  if (safe(order.speedFactor)) return order.speedFactor;
  const reduced = order.speedFactor * 0.45;
  if (safe(reduced)) return reduced;
  // Do not permanently suppress an already committed risk departure.
  const waiting = ship.trafficProgress?.waiting ?? 0;
  return waiting >= 8 ? Math.min(order.speedFactor, 0.35) : 0;
}
