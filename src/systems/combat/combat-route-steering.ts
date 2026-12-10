import type { MineContactLevel, ShipMineDefinition } from '../../core/combat-types';
import { detectShipMine } from './mine-detection-service';
import {
  combatDetourProfile,
  combatLateralWaypoint,
  combatRouteHeading,
  ordinaryCombatNavigation,
  tacticalGuidancePoint,
} from './combat-asteroid-routing';
import {
  routeEntrySpeedLimit,
  routeLateralSpeed,
  routePlannedSpeed,
  routeRecoverySpeedFactor,
  ROUTE_ACCELERATION_MARGIN,
} from '../../core/field-geometry';
import { shieldWorldCenter } from '../../core/ship-contact-geometry';
import { asteroidCoverHeading } from './combat-asteroid-cover';
import { predictedCollisionEvasion } from './combat-collision-evasion';
import { evaluateSteeringSafety } from './combat-steering-safety';
import type { CombatFlightIntent } from './combat-flight-intent';
import type {
  MutableCombatant,
  StrategicCombatArenaOptions,
  CombatPoint,
  StrategicCombatSide,
  MutableMine,
} from './strategic-combat-types';
import { clamp, distance, normalize } from './strategic-combat-geometry';
import { EDGE_WARNING_DISTANCE, EDGE_PADDING } from './strategic-combat-geometry';

function arenaBoundaryAvoidance(
  combatant: MutableCombatant,
  arena: StrategicCombatArenaOptions
): { readonly x: number; readonly y: number; readonly strength: number } | null {
  const warning = Math.max(
    120,
    Math.min(EDGE_WARNING_DISTANCE, arena.width * 0.22, arena.height * 0.22)
  );
  const padding = arena.useFieldBounds ? 0 : EDGE_PADDING;
  const left = combatant.position.x - padding;
  const right = arena.width - padding - combatant.position.x;
  const top = combatant.position.y - padding;
  const bottom = arena.height - padding - combatant.position.y;
  let x = 0;
  let y = 0;
  let strongest = 0;

  const push = (distanceToEdge: number, dx: number, dy: number): void => {
    if (distanceToEdge >= warning) return;
    const raw = clamp((warning - Math.max(0, distanceToEdge)) / warning, 0, 1);
    const strength = raw * raw;
    x += dx * strength;
    y += dy * strength;
    strongest = Math.max(strongest, strength);
  };

  push(left, 1, 0);
  push(right, -1, 0);
  push(top, 0, 1);
  push(bottom, 0, -1);
  if (strongest <= 0) return null;
  const direction = normalize(x, y);
  return { x: direction.x, y: direction.y, strength: strongest };
}

function obstacleAvoidance(
  combatant: MutableCombatant,
  arena: StrategicCombatArenaOptions
): CombatPoint | null {
  let x = 0;
  let y = 0;
  let weight = 0;
  for (const obstacle of arena.obstacles ?? []) {
    const dx = combatant.position.x - obstacle.position.x;
    const dy = combatant.position.y - obstacle.position.y;
    const range = Math.hypot(dx, dy);
    const safe = obstacle.radius + 150;
    if (range >= safe) continue;
    const direction = normalize(dx, dy);
    const strength = clamp((safe - range) / safe, 0, 1);
    x += direction.x * strength;
    y += direction.y * strength;
    weight += strength;
  }
  return weight > 0 ? normalize(x, y) : null;
}

export function mineDetection(
  mine: ShipMineDefinition,
  viewer: MutableCombatant,
  minePosition: CombatPoint
): MineContactLevel {
  return detectShipMine(mine, {
    crewSkill: viewer.setup.sensorCrewSkill ?? 0,
    sensorTier: viewer.setup.sensorTier ?? 0,
    sensorRangeMeters: viewer.setup.sensorRangeMeters ?? 0,
    sensorRangeMultiplier: viewer.setup.sensorRangeMultiplier ?? 1,
    distanceMeters: distance(viewer.position, minePosition),
  }).level;
}

/** Avoid detectable mines using the current drift and planned heading. */
export function avoidDetectedMine(
  combatant: MutableCombatant,
  side: StrategicCombatSide,
  mines: readonly MutableMine[],
  desired: CombatPoint
): CombatPoint | null {
  const heading = normalize(
    combatant.velocity.x + desired.x * 65,
    combatant.velocity.y + desired.y * 65
  );
  const threat = mines
    .filter((mine) => mine.owner !== side)
    .filter((mine) => mineDetection(mine.definition, combatant, mine.position) !== 'hidden')
    .map((mine) => {
      const dx = mine.position.x - combatant.position.x;
      const dy = mine.position.y - combatant.position.y;
      const along = dx * heading.x + dy * heading.y;
      const lateral = dx * -heading.y + dy * heading.x;
      const safe = mine.definition.triggerRadiusMeters + 75;
      return { mine, along, lateral, safe };
    })
    .filter(
      (entry) => entry.along >= -40 && entry.along < 380 && Math.abs(entry.lateral) < entry.safe
    )
    .sort((a, b) => a.along - b.along)[0];
  if (!threat) return null;
  const evadeSide = threat.lateral >= 0 ? -1 : 1;
  return normalize(
    heading.x * 0.45 - heading.y * evadeSide,
    heading.y * 0.45 + heading.x * evadeSide
  );
}

function applyMineAvoidance(direction: CombatPoint, avoidance: CombatPoint | null): CombatPoint {
  if (!avoidance) return direction;
  return normalize(direction.x + avoidance.x * 2, direction.y + avoidance.y * 2);
}

function combatRouteDestination(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  arena: StrategicCombatArenaOptions,
  direction: CombatPoint,
  intentKind: CombatFlightIntent['kind'],
  intendedDestination?: CombatPoint
): CombatPoint {
  const directionalGoal = {
    x: ship.position.x + direction.x * 700,
    y: ship.position.y + direction.y * 700,
  };
  if (ship.tactic === 'flee') return ship.escapeGate ?? arena.exitPoint ?? directionalGoal;
  // The committed pass or explicit intercept owns its actual destination.
  if (intentKind === 'pass') return ship.flightPass?.destination ?? directionalGoal;
  if (intentKind === 'ram') return intendedDestination ?? enemy.position;
  return intendedDestination ?? directionalGoal;
}

function pursuerObstacle(enemy: MutableCombatant) {
  const shield = enemy.setup.shieldGeometry;
  return {
    id: 'ship:' + enemy.setup.id,
    position: shield
      ? shieldWorldCenter(enemy.position, enemy.headingRadians, shield)
      : enemy.position,
    radius: Math.max(shield?.radiusX ?? 30, shield?.radiusY ?? 30),
    velocity: enemy.velocity,
  };
}

/** Tactical alternatives use the same point planner; a ram or escape keeps its own goal. */
function tacticalFallbackRadius(
  ship: MutableCombatant,
  kind: CombatFlightIntent['kind'],
  hasDestination: boolean
): number {
  if (kind === 'ram' || kind === 'escape') return 0;
  if (hasDestination && (kind === 'intercept' || kind === 'pursuit')) {
    return Math.max(180, (ship.strategy?.desiredRange ?? 300) * 0.8);
  }
  return 180;
}

function routeTravelDirection(
  direction: CombatPoint,
  waypoint: CombatPoint | null,
  cover: CombatPoint | null,
  obstacle: CombatPoint | null,
  routeBlocked: boolean,
  fleeing: boolean
): CombatPoint {
  if (routeBlocked) return obstacle ?? direction;
  if (fleeing) return waypoint ?? direction;
  return waypoint ?? cover ?? direction;
}

/** Apply recovery only to stalled maneuvering, not a committed attack or escape. */
export function tacticalRouteRecoverySpeed(
  ship: MutableCombatant,
  direction: CombatPoint,
  factor: number,
  kind: CombatFlightIntent['kind'],
  blocked: boolean
): number {
  const waiting = ship.trafficProgress?.waiting ?? 0;
  if (kind === 'ram' || kind === 'pass' || kind === 'escape') return blocked ? 0 : factor;
  if (blocked) return Math.min(factor, routeRecoverySpeedFactor(waiting));
  const waypoint = ship.asteroidRoute?.[0];
  if (!waypoint || !ordinaryCombatNavigation(ship, kind)) return factor;
  if ((ship.asteroidRoute?.length ?? 0) < 2 && waiting < 4) return factor;
  const aim = tacticalGuidancePoint(ship, waypoint);
  const dx = aim.x - ship.position.x;
  const dy = aim.y - ship.position.y;
  const length = Math.hypot(dx, dy);
  if (length < 1 || (dx * direction.x + dy * direction.y) / length < 0.98) return factor;
  const profile = combatDetourProfile(ship);
  const baseSpeed = profile.cruiseSpeed;
  const limit = routeEntrySpeedLimit(
    ship.position,
    waypoint,
    {
      velocity: ship.velocity,
      headingRadians: ship.headingRadians,
      acceleration: profile.acceleration,
      turnRate: profile.turnRate,
    },
    baseSpeed * factor
  );
  const route = [ship.asteroidRouteOrigin ?? ship.position, ...ship.asteroidRoute!];
  const cornerLimit = routePlannedSpeed(ship.position, route, 1, profile);
  return Math.min(factor, Math.max(0.25, Math.min(limit, cornerLimit) / baseSpeed));
}

/** Only a validated compact offset may retain the bow for navigation alone. */
export function tacticalLateralSpeed(
  ship: MutableCombatant,
  direction: CombatPoint,
  kind: CombatFlightIntent['kind']
): number | undefined {
  if (kind !== 'intercept' && kind !== 'pursuit') return undefined;
  if ((ship.asteroidRoute?.length ?? 0) < 2) return undefined;
  const offset = combatLateralWaypoint(ship);
  if (!offset) return undefined;
  const { waypoint, profile } = offset;
  const dx = waypoint.x - ship.position.x;
  const dy = waypoint.y - ship.position.y;
  const range = Math.hypot(dx, dy);
  if (range < 1 || (dx * direction.x + dy * direction.y) / range < 0.98) return undefined;
  const { cruiseSpeed, acceleration } = profile;
  const brakingSpeed = Math.sqrt(2 * acceleration * ROUTE_ACCELERATION_MARGIN * range);
  return Math.min(routeLateralSpeed(cruiseSpeed), brakingSpeed) / cruiseSpeed;
}

export function steerCombatRoute(
  combatant: MutableCombatant,
  enemy: MutableCombatant,
  side: StrategicCombatSide,
  deltaSeconds: number,
  arena: StrategicCombatArenaOptions,
  activeMines: readonly MutableMine[],
  toward: CombatPoint,
  deliberateRam: boolean,
  posture: {
    direction: CombatPoint;
    targetSpeedFactor: number;
    intentKind: CombatFlightIntent['kind'];
    destination?: CombatPoint;
  }
): {
  direction: CombatPoint;
  targetSpeedFactor: number;
  clear: boolean;
  canAim: boolean;
  routeLateralSpeedFactor?: number;
} {
  let { direction, targetSpeedFactor } = posture;
  const mineAvoidance = avoidDetectedMine(combatant, side, activeMines, direction);
  // A fleeing ship has ONE persistent pursuer-clearance controller below.
  // Mixing generic collision evasion with its escape detour made the heading
  // jump between competing avoidance directions on consecutive frames.
  const evasion =
    deliberateRam || combatant.tactic === 'flee'
      ? null
      : predictedCollisionEvasion(combatant, enemy, side, toward, targetSpeedFactor);
  if (evasion) {
    direction = evasion.direction;
    targetSpeedFactor = evasion.speedFactor;
  }

  if (deliberateRam) {
    direction = posture.direction;
    targetSpeedFactor = 1;
    combatant.combatIntent = 'RAMMEN';
  }
  const fleeing = posture.intentKind === 'escape';
  const cover = deliberateRam || fleeing ? null : asteroidCoverHeading(combatant, enemy, arena);
  const destination = combatRouteDestination(
    combatant,
    enemy,
    arena,
    direction,
    posture.intentKind,
    evasion ? undefined : posture.destination
  );
  const waypoint = combatRouteHeading(
    combatant,
    destination,
    arena,
    deltaSeconds,
    fleeing && enemy.hullHp > 0 ? [pursuerObstacle(enemy)] : [],
    tacticalFallbackRadius(combatant, posture.intentKind, !evasion && Boolean(posture.destination)),
    posture.intentKind
  );
  const routeBlocked = waypoint?.x === 0 && waypoint.y === 0;
  const obstacle = obstacleAvoidance(combatant, arena);
  direction = applyMineAvoidance(
    routeTravelDirection(direction, waypoint, cover, obstacle, routeBlocked, fleeing),
    mineAvoidance
  );
  // Never override a committed asteroid clearance waypoint with radial repulsion.
  if (obstacle && !waypoint && !fleeing) {
    direction = normalize(direction.x + obstacle.x * 2.4, direction.y + obstacle.y * 2.4);
  }

  targetSpeedFactor = tacticalRouteRecoverySpeed(
    combatant,
    direction,
    targetSpeedFactor,
    posture.intentKind,
    routeBlocked
  );

  const boundary = arenaBoundaryAvoidance(combatant, arena);
  ({ direction, targetSpeedFactor } = applyBoundarySteering(
    combatant,
    direction,
    targetSpeedFactor,
    boundary
  ));

  const safety = evaluateSteeringSafety(combatant, {
    mines: Boolean(mineAvoidance),
    obstacle: Boolean(obstacle),
    boundary: Boolean(boundary),
    waypoint: Boolean(waypoint) && !routeBlocked,
    cover: Boolean(cover),
    collision: Boolean(evasion),
    detour: routeBlocked,
  });
  return finishTacticalSteering(
    combatant,
    direction,
    targetSpeedFactor,
    posture.intentKind,
    safety
  );
}

function applyBoundarySteering(
  ship: MutableCombatant,
  direction: CombatPoint,
  targetSpeedFactor: number,
  boundary: ReturnType<typeof arenaBoundaryAvoidance>
) {
  if (!boundary || ship.tactic === 'flee') return { direction, targetSpeedFactor };
  const weight = 1.8 + boundary.strength * 4.2;
  return {
    direction: normalize(direction.x + boundary.x * weight, direction.y + boundary.y * weight),
    targetSpeedFactor: Math.min(targetSpeedFactor, Math.max(0.38, 0.76 - boundary.strength * 0.34)),
  };
}

function finishTacticalSteering(
  ship: MutableCombatant,
  direction: CombatPoint,
  targetSpeedFactor: number,
  kind: CombatFlightIntent['kind'],
  safety: { clear: boolean; canAim: boolean }
) {
  const lateral = safety.canAim ? tacticalLateralSpeed(ship, direction, kind) : undefined;
  return {
    direction,
    targetSpeedFactor,
    ...safety,
    ...(lateral === undefined ? {} : { routeLateralSpeedFactor: lateral }),
  };
}
