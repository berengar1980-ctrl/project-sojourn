import type { LocalAsteroid, LocalShipState } from '../../core/local-space-types';
import type { WorldPoint } from '../../core/world-types';
import { localAsteroidContactRadius, solidFieldRockObstacles } from './local-asteroid-footprint';
import { previewFlightContact, type ShipFlightPerformance } from '../../core/ship-flight-physics';
import { advanceAutopilotRoute } from './local-space-autopilot';
import { routeLegTravelSeconds } from '../../core/field-geometry';

export interface PredictedAsteroidHazard {
  readonly asteroid: LocalAsteroid;
  readonly predictedPosition: WorldPoint;
  readonly timeToCrossing: number;
}

/** Predict the moving rock where the autopilot will cross its line, not only where it is now. */
export function findRouteAsteroidHazard(
  ship: LocalShipState,
  waypoint: WorldPoint,
  asteroids: readonly LocalAsteroid[],
  clearance: number,
  cruiseSpeed: number,
  excludedId: string | null = null,
  acceleration?: number
): PredictedAsteroidHazard | null {
  const dx = waypoint.x - ship.position.x;
  const dy = waypoint.y - ship.position.y;
  const length2 = dx * dx + dy * dy;
  if (length2 < 16) return null;
  let best: PredictedAsteroidHazard | null = null;
  let bestGap = Infinity;
  const segmentLength = Math.sqrt(length2);
  const speed = Math.max(18, cruiseSpeed);
  const velocityX = ship.velocity?.x ?? 0;
  const velocityY = ship.velocity?.y ?? 0;
  const initialSpeed = (velocityX * dx + velocityY * dy) / segmentLength;
  const travelSeconds = (projection: number) =>
    acceleration === undefined
      ? (segmentLength * projection) / speed
      : routeLegTravelSeconds(segmentLength * projection, initialSpeed, speed, acceleration);
  for (const asteroid of asteroids) {
    if (!asteroid.routeBlocking || asteroid.id === excludedId) continue;
    // Two predictive iterations track a rock crossing the line while our ship approaches.
    let projection = Math.max(
      0,
      Math.min(
        1,
        ((asteroid.position.x - ship.position.x) * dx +
          (asteroid.position.y - ship.position.y) * dy) /
          length2
      )
    );
    let seconds = Math.min(4.5, travelSeconds(projection));
    let predicted: WorldPoint = {
      x: asteroid.position.x + asteroid.physics.velocity.x * seconds,
      y: asteroid.position.y + asteroid.physics.velocity.y * seconds,
    };
    projection = Math.max(
      0,
      Math.min(
        1,
        ((predicted.x - ship.position.x) * dx + (predicted.y - ship.position.y) * dy) / length2
      )
    );
    seconds = travelSeconds(projection);
    if (seconds > 4.5) continue;
    predicted = {
      x: asteroid.position.x + asteroid.physics.velocity.x * seconds,
      y: asteroid.position.y + asteroid.physics.velocity.y * seconds,
    };
    const near = {
      x: ship.position.x + dx * projection,
      y: ship.position.y + dy * projection,
    };
    const gap =
      Math.hypot(predicted.x - near.x, predicted.y - near.y) -
      localAsteroidContactRadius(asteroid) -
      clearance;
    // The current overlap is handled by collision physics; do not teleport out of it.
    if (gap > 12 || projection < 0.025) continue;
    if (gap < bestGap) {
      bestGap = gap;
      best = { asteroid, predictedPosition: predicted, timeToCrossing: seconds };
    }
  }
  return best;
}

export function asteroidAvoidanceOdds(pilotingSkill: number, sensorSkill: number, seconds: number) {
  const normalize = (skill: number) => Math.max(0, Math.min(100, skill)) / 100;
  const warning = Math.max(0.35, Math.min(1, seconds / 2));
  return {
    detect: Math.min(0.94, (0.12 + normalize(sensorSkill) * 0.82) * warning),
    react: Math.min(0.94, (0.06 + normalize(pilotingSkill) * 0.88) * warning),
  };
}

/** Both crew stations must pass independently; only one check is allowed per obstruction. */
export function crewAvoidsAsteroid(
  pilotingSkill: number,
  sensorSkill: number,
  seconds: number,
  random: () => number
): boolean {
  const odds = asteroidAvoidanceOdds(pilotingSkill, sensorSkill, seconds);
  return random() < odds.detect && random() < odds.react;
}

/** Use a detached actual route follower to detect drift into moving rocks. */
export function previewRouteAsteroidHazard(
  ship: LocalShipState,
  route: readonly WorldPoint[],
  index: number,
  asteroids: readonly LocalAsteroid[],
  clearance: number,
  cruiseSpeed: number,
  performance: ShipFlightPerformance
): PredictedAsteroidHazard | null {
  if (!route[index]) return null;
  let nextIndex = index;
  const { onTractorAnchor: _observer, ...maneuver } = performance.maneuver ?? {};
  const safePerformance = { ...performance, maneuver };
  const forecast = previewFlightContact(
    ship,
    solidFieldRockObstacles(asteroids),
    clearance,
    cruiseSpeed * 1.65,
    (trial, dt) => {
      const result = advanceAutopilotRoute(
        trial,
        route,
        nextIndex,
        cruiseSpeed,
        dt,
        true,
        true,
        1,
        undefined,
        safePerformance
      );
      nextIndex = result.nextIndex;
    }
  );
  if (!forecast) return null;
  const asteroid = asteroids.find((rock) => rock.id === forecast.obstacle.id);
  if (!asteroid) return null;
  const seconds = forecast.timeSeconds;
  return {
    asteroid,
    timeToCrossing: seconds,
    predictedPosition: {
      x: asteroid.position.x + (asteroid.physics?.velocity.x ?? 0) * seconds,
      y: asteroid.position.y + (asteroid.physics?.velocity.y ?? 0) * seconds,
    },
  };
}
