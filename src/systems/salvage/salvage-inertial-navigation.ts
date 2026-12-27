import {
  leadWorkPoint,
  relativeWorkSpeed,
  stoppedAtPoint,
} from '../local-space/local-space-work-geometry';
import { advanceManualFlight, type ManualFlightInput } from '../navigation/manual-flight-control';
import type { SalvageWreck } from '../../core/salvage-types';
import type { LocalShipState } from '../../core/local-space-types';
import type { WorldPoint } from '../../core/world-types';
import { shipFlightBounds } from '../../core/ship-flight-physics';
import type { InertialNavigationRuntime } from '../navigation/inertial-navigation-runtime';
import { solidFieldRockObstacles } from '../local-space/local-asteroid-footprint';
import { fieldTrafficObstacles } from '../navigation/field-traffic-obstacles';
import {
  advanceSalvageWorkStationKeeping,
  clampPoint,
  salvageApproachInRange,
  salvageTrafficSolids,
  workPoint,
} from './salvage-work-navigation';
import type { SalvageRuntimeOptions } from './salvage-local-space-types';

export function advanceSalvageInertialNavigation(
  runtime: InertialNavigationRuntime,
  options: SalvageRuntimeOptions,
  ship: LocalShipState,
  targetPoint: WorldPoint,
  deltaSeconds: number,
  wreck?: SalvageWreck | null
): void {
  const drift = wreck?.driftVelocity;
  let target = targetPoint;
  if (wreck && drift && Math.hypot(drift.x, drift.y) > 0) {
    const fast = Math.hypot(drift.x, drift.y) > 8;
    const hold = workPoint(ship, wreck);
    const distance = Math.hypot(ship.position.x - hold.x, ship.position.y - hold.y);
    const closing = relativeWorkSpeed(ship, drift);
    // Match relative drift inside the normal rendezvous envelope; requiring
    // near-zero world speed here causes repeated approach/brake cycles.
    if (distance <= 32 && closing <= 32) {
      advanceSalvageWorkStationKeeping(
        ship,
        hold,
        wreck.position,
        deltaSeconds,
        options.flightPerformance,
        shipFlightBounds(options.field.width, options.field.height),
        drift
      );
      return;
    }
    if (fast) target = leadWorkPoint(ship, hold, drift, options.approachSpeed, options.field);
  }
  runtime.advance(
    {
      ship,
      target,
      performance: options.flightPerformance ?? {
        combatSpeed: options.approachSpeed,
        accelerationMetersPerSecond2: 30,
        turnRateRadiansPerSecond: 1.15 * (options.turnRateMultiplier ?? 1),
      },
      obstacles: [
        ...solidFieldRockObstacles(salvageTrafficSolids(options.field)),
        ...fieldTrafficObstacles(options.field, 'player'),
      ],
      clearance: Math.max(32, (options.shipLengthMeters ?? 70) * 0.46),
      bounds: shipFlightBounds(options.field.width, options.field.height),
      adaptiveSearch: true,
      preferForwardTravel: true,
    },
    deltaSeconds
  );
}

export function salvageNavigationArrived(
  ship: LocalShipState,
  target: WorldPoint,
  wreck: SalvageWreck | null,
  diagnosing: boolean
): boolean {
  if (!wreck) return stoppedAtPoint(ship, target);
  const inRange = salvageApproachInRange(ship.position, wreck, diagnosing);
  return inRange && salvageSpeedMatched(ship, wreck);
}

export function salvageSpeedMatched(ship: LocalShipState, wreck: SalvageWreck): boolean {
  const drift = wreck.driftVelocity;
  const speed = relativeWorkSpeed(ship, drift);
  if (!drift || Math.hypot(drift.x, drift.y) > 8) return speed <= 8;
  return relativeWorkSpeed(ship) <= 8 && speed <= 12;
}

export function salvageApproachPoint(
  options: SalvageRuntimeOptions,
  ship: LocalShipState,
  wreck: SalvageWreck
): WorldPoint {
  return clampPoint(workPoint(ship, wreck), options.field.width, options.field.height);
}

export function advanceSalvageManualFlight(
  options: SalvageRuntimeOptions,
  ship: LocalShipState,
  input: ManualFlightInput,
  dt: number
): void {
  advanceManualFlight(
    ship,
    input,
    options.flightPerformance ?? {
      combatSpeed: options.approachSpeed,
      accelerationMetersPerSecond2: 30,
      turnRateRadiansPerSecond: 1.15 * (options.turnRateMultiplier ?? 1),
    },
    shipFlightBounds(options.field.width, options.field.height),
    dt
  );
}
