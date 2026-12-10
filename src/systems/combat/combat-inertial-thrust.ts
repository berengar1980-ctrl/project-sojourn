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
  const clearance = Math.max(
    25,
    ship.setup.shieldGeometry?.radiusX ?? 30,
    ship.setup.shieldGeometry?.radiusY ?? 30
  );
  const horizon = combatForecastHorizon(ship, order.acceleration);
  const obstacles = nearbyCombatObstacles(ship, arena, order, clearance, horizon);
  if (!obstacles.length) return order.speedFactor;
  const safe = (factor: number) =>
    !previewFlightContact(
      ship,
      obstacles,
      clearance,
      order.baseSpeed * 1.65,
      (trial, dt) => advanceCombatForecast(trial, arena, order, factor, dt),
      horizon
    );
  for (const fraction of [1, 0.7, 0.45, 0.2]) {
    const candidate = order.speedFactor * fraction;
    if (safe(candidate)) return candidate;
  }
  // Do not permanently suppress an already committed risk departure.
  const waiting = ship.trafficProgress?.waiting ?? 0;
  return waiting >= 8 ? Math.min(order.speedFactor, 0.35) : 0;
}

function nearbyCombatObstacles(
  ship: MutableCombatant,
  arena: StrategicCombatArenaOptions,
  order: CombatPreviewOrder,
  clearance: number,
  horizon: number
) {
  const reach = Math.max(order.baseSpeed * 1.65, Math.hypot(ship.velocity.x, ship.velocity.y));
  return routeObstacles(arena).filter((rock) => {
    const drift = Math.hypot(rock.velocity?.x ?? 0, rock.velocity?.y ?? 0);
    const radius = (reach + drift) * horizon + rock.radius + clearance;
    return (
      Math.hypot(ship.position.x - rock.position.x, ship.position.y - rock.position.y) <= radius
    );
  });
}

/** Re-evaluate the live tactical order over its braking horizon, never a fixed long pursuit. */
export function combatForecastHorizon(ship: MutableCombatant, acceleration: number): number {
  const speed = Math.hypot(ship.velocity.x, ship.velocity.y);
  return Math.max(2.4, Math.min(4.2, 0.65 + speed / Math.max(1, acceleration)));
}

function advanceCombatForecast(
  trial: MutableCombatant,
  arena: StrategicCombatArenaOptions,
  order: CombatPreviewOrder,
  factor: number,
  dt: number
): void {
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
}
