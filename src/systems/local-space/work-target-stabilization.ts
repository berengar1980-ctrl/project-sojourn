import type { LocalAsteroid, LocalSpaceInstance } from '../../core/local-space-types';
import type { PhysicalShipState } from '../../core/physical-ship-state';
import type { ShipDefinition } from '../../core/ship-types';
import { shipContactMassProperties } from '../../core/ship-contact-mass';
import { shipShieldGeometry } from '../../core/ship-contact-geometry';
import { circleRouteLegClear, squaredDistance } from '../../core/field-geometry';
import { isLogisticsDepotId } from '../../core/logistics-depot';
import {
  calculateShipEnergy,
  getShipComponent,
  type InstalledShipComponents,
} from '../ships/ship-component-service';
import { localAsteroidContactRadius } from './local-asteroid-footprint';

export const WORK_TARGET_DRIFT_SPEED = 5.8;
const MAX_TARGET_DECELERATION = 4;
const MAX_SHIP_REACTION_ACCELERATION = 1.5;

export interface WorkTractorSetup {
  readonly range: number;
  readonly shipMass: number;
}

/** One equipment resolution for both worker roles and player/NPC ships. */
export function resolveWorkTractor(
  ship: ShipDefinition,
  installed: InstalledShipComponents
): WorkTractorSetup {
  const energy = calculateShipEnergy(installed);
  const ranges = (installed.tractor ?? []).map((id) => getShipComponent('tractor', id)?.range ?? 0);
  const range = energy.output > 0 && energy.baseFree >= 0 ? Math.max(0, ...ranges) : 0;
  return {
    range,
    shipMass: shipContactMassProperties(ship.nominalLengthMeters, shipShieldGeometry(ship)).mass,
  };
}

export function workTargetNeedsStabilization(target: LocalAsteroid): boolean {
  if (!target.physics || target.stationKeeping || isLogisticsDepotId(target.id)) return false;
  const speed = Math.hypot(target.physics.velocity.x, target.physics.velocity.y);
  return speed > WORK_TARGET_DRIFT_SPEED + 1e-8;
}

/** Vectoring tractor field: limited equal-and-opposite impulse at the mass center.
 * No position snap, no global drag, no new body integration or collision authority. */
export function stabilizeWorkTarget(
  ship: PhysicalShipState,
  target: LocalAsteroid,
  tractor: WorkTractorSetup | undefined,
  seconds: number,
  obstacles: readonly LocalAsteroid[]
): boolean {
  if (!tractor || tractor.range <= 0 || seconds <= 0 || !workTargetNeedsStabilization(target)) {
    return false;
  }
  const mass = target.physics.mass;
  if (!Number.isFinite(mass) || mass <= 0 || tractor.shipMass <= 0) return false;
  if (squaredDistance(ship.position, target.position) > tractor.range ** 2) return false;
  const obstructed = obstacles.some((rock) => {
    if (rock.id === target.id || !rock.routeBlocking) return false;
    const radius = localAsteroidContactRadius(rock);
    return !circleRouteLegClear(ship.position, target.position, rock.position, radius);
  });
  if (obstructed) return false;
  const velocity = target.physics.velocity;
  const speed = Math.hypot(velocity.x, velocity.y);
  const impulse = Math.min(
    mass * (speed - WORK_TARGET_DRIFT_SPEED),
    mass * MAX_TARGET_DECELERATION * seconds,
    tractor.shipMass * MAX_SHIP_REACTION_ACCELERATION * seconds
  );
  const x = (velocity.x / speed) * impulse;
  const y = (velocity.y / speed) * impulse;
  target.physics.velocity = { x: velocity.x - x / mass, y: velocity.y - y / mass };
  const vx = ship.velocity.x + x / tractor.shipMass;
  const vy = ship.velocity.y + y / tractor.shipMass;
  ship.velocity = { x: vx, y: vy };
  return true;
}

export function stabilizeMiningTarget(
  options: {
    readonly instance: LocalSpaceInstance;
    readonly workTractor?: WorkTractorSetup;
    readonly additionalObstacles?: () => readonly LocalAsteroid[];
  },
  target: LocalAsteroid | null,
  seconds: number,
  enabled: boolean
): boolean {
  if (!target || !enabled) return false;
  const { instance, workTractor } = options;
  const extra = options.additionalObstacles?.() ?? [];
  return stabilizeWorkTarget(instance.ship, target, workTractor, seconds, [
    ...instance.asteroids,
    ...extra,
  ]);
}
