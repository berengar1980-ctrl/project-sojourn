import type {
  LocalAsteroid,
  LocalShipState,
  LocalSpaceInstance,
} from '../../core/local-space-types';
import type { WorldPoint } from '../../core/world-types';
import {
  shipFlightBounds,
  turnShipTowardHeading,
  type ShipFlightPerformance,
  type ShipFlightBounds,
} from '../../core/ship-flight-physics';
import { heading } from './local-space-motion';
import { advancePositionKeeping, trackWorkPosition } from './local-space-station-keeping';
import {
  leadWorkPoint,
  MINING_STANDOFF,
  relativeWorkSpeed,
  withinWorkRange,
  workPointFromDirection,
} from './local-space-work-geometry';
import type { LocalSpaceServiceOptions } from './local-space-options';

const MAX_TURN_RATE = 1.15;
const MINING_CORRECTION_SPEED = Math.hypot(4.5, 3.5);
const MINING_CORRECTION_THRUST = 0.4;

interface MiningFormationOptions {
  readonly ship: LocalShipState;
  readonly asteroid: LocalAsteroid;
  readonly asteroids: readonly LocalAsteroid[];
  readonly holdOffset: WorldPoint | null;
  readonly shieldRadiusX: number;
  readonly deltaSeconds: number;
  readonly performance?: ShipFlightPerformance;
  readonly bounds?: ShipFlightBounds;
}

function closestClosingDebris(
  ship: LocalShipState,
  asteroids: readonly LocalAsteroid[],
  shieldRadiusX: number
): { dx: number; dy: number } | null {
  const threat = asteroids
    .filter((asteroid) => asteroid.kind === 'debris')
    .map((asteroid) => {
      const dx = asteroid.position.x - ship.position.x;
      const dy = asteroid.position.y - ship.position.y;
      return { asteroid, dx, dy, range: Math.hypot(dx, dy) };
    })
    .filter(({ asteroid, dx, dy, range }) => {
      if (range > shieldRadiusX + asteroid.radius + 32) return false;
      const closing = dx * asteroid.physics.velocity.x + dy * asteroid.physics.velocity.y;
      return closing < 0;
    })
    .sort((a, b) => a.range - b.range)[0];

  return threat ? { dx: threat.dx, dy: threat.dy } : null;
}

export function advanceMiningFormation(options: MiningFormationOptions): void {
  const { ship, asteroid, holdOffset, deltaSeconds } = options;
  if (!holdOffset) {
    ship.lateralThrust = 0;
    ship.turnRateRadiansPerSecond = 0;
    ship.angularThrust = 0;
    return;
  }

  const desiredPosition = {
    x: asteroid.position.x + holdOffset.x,
    y: asteroid.position.y + holdOffset.y,
  };
  const desiredHeading = heading(ship.position, asteroid.position);
  const turnRate = options.performance?.turnRateRadiansPerSecond ?? MAX_TURN_RATE;
  turnShipTowardHeading(
    ship,
    desiredHeading,
    turnRate * 0.35,
    deltaSeconds,
    options.performance?.authority
  );

  const sideX = -Math.sin(ship.headingRadians);
  const sideY = Math.cos(ship.headingRadians);
  const threat = closestClosingDebris(ship, options.asteroids, options.shieldRadiusX);
  // Debris avoidance changes the hold point, not the velocity regulator.
  const avoidance = threat ? (threat.dx * sideX + threat.dy * sideY >= 0 ? -1 : 1) : 0;
  const hold = {
    x: desiredPosition.x + (sideX * avoidance * 3.5) / 0.13,
    y: desiredPosition.y + (sideY * avoidance * 3.5) / 0.13,
  };
  advancePositionKeeping(
    ship,
    hold,
    deltaSeconds,
    options.performance,
    MINING_CORRECTION_SPEED,
    MINING_CORRECTION_THRUST,
    options.bounds,
    asteroid.physics?.velocity,
    30
  );
}

export function advanceFieldMiningFormation(
  instance: LocalSpaceInstance,
  asteroid: LocalAsteroid,
  holdOffset: WorldPoint | null,
  shieldRadiusX: number,
  deltaSeconds: number,
  performance?: ShipFlightPerformance
): void {
  advanceMiningFormation({
    ship: instance.ship,
    asteroid,
    asteroids: instance.asteroids,
    holdOffset,
    shieldRadiusX,
    deltaSeconds,
    ...(performance ? { performance } : {}),
    bounds: shipFlightBounds(instance.width, instance.height),
  });
}

export function miningInRange(ship: LocalShipState, rock: LocalAsteroid): boolean {
  return withinWorkRange(ship.position, rock.position, rock.radius, MINING_STANDOFF, 12);
}

/** Match a drifting rock before committing to the hold. */
export function miningRendezvous(
  options: LocalSpaceServiceOptions,
  rock: LocalAsteroid,
  endpoint: WorldPoint,
  dt: number
): WorldPoint | boolean {
  const { instance, flightPerformance, approachSpeed } = options;
  const { ship } = instance;
  const drift = rock.physics.velocity;
  const dx = ship.position.x - rock.position.x;
  const dy = ship.position.y - rock.position.y;
  const gap = Math.hypot(dx, dy) - rock.radius;
  const direction = { x: dx, y: dy };
  const hold = workPointFromDirection(rock.position, rock.radius, MINING_STANDOFF, direction);
  if (gap > MINING_STANDOFF + 32 || relativeWorkSpeed(ship, drift) > 32) {
    const speed = flightPerformance?.combatSpeed ?? approachSpeed;
    const error = Math.hypot(endpoint.x - rock.position.x, endpoint.y - rock.position.y);
    const stale = Math.abs(error - rock.radius - MINING_STANDOFF) > 12;
    return leadWorkPoint(ship, stale ? hold : endpoint, drift, speed, instance);
  }
  const angle = trackWorkPosition(
    ship,
    hold,
    rock.position,
    dt,
    flightPerformance,
    shipFlightBounds(instance.width, instance.height),
    drift,
    MAX_TURN_RATE * (options.turnRateMultiplier ?? 1)
  );
  const settled = Math.abs(angle) <= 0.06 && relativeWorkSpeed(ship, drift) <= 2;
  return settled && miningInRange(ship, rock);
}
