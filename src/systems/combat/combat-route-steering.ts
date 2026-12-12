import type { MineContactLevel, ShipMineDefinition } from '../../core/combat-types';
import { detectShipMine } from './mine-detection-service';
import { asteroidCoverHeading } from './combat-asteroid-cover';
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
    const shield = combatant.setup.shieldGeometry;
    const safe = obstacle.radius + Math.max(shield?.radiusX ?? 30, shield?.radiusY ?? 30) + 10;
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

function ramDestinationAllowed(
  combatant: MutableCombatant,
  deliberateRam: boolean,
  boundary: boolean
): boolean {
  // A restaging order near the edge must respect inward steering; a committed
  // impact retains its intended target and swept obstacle checks.
  return deliberateRam && (!boundary || combatant.ramApproach?.phase === 'impact');
}

function tacticalCover(
  combatant: MutableCombatant,
  enemy: MutableCombatant,
  arena: StrategicCombatArenaOptions,
  kind: CombatFlightIntent['kind'],
  direction: CombatPoint,
  deliberateRam: boolean
): CombatPoint | null {
  if (deliberateRam || kind === 'escape' || kind === 'boarding') return null;
  if (kind === 'cover') return direction;
  return combatant.regularManeuver ? null : asteroidCoverHeading(combatant, enemy, arena);
}

export function steerCombatRoute(
  combatant: MutableCombatant,
  enemy: MutableCombatant,
  side: StrategicCombatSide,
  _deltaSeconds: number,
  arena: StrategicCombatArenaOptions,
  activeMines: readonly MutableMine[],
  _toward: CombatPoint,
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
  destination?: CombatPoint;
} {
  let { direction, targetSpeedFactor } = posture;
  const mineAvoidance = avoidDetectedMine(combatant, side, activeMines, direction);
  const cover = tacticalCover(
    combatant,
    enemy,
    arena,
    posture.intentKind,
    direction,
    deliberateRam
  );
  // Only tactical goals here. The common maneuver planner owns obstacle avoidance.
  direction = applyMineAvoidance(cover ?? direction, mineAvoidance);
  if (deliberateRam) {
    direction = posture.direction;
    targetSpeedFactor = 1;
    combatant.combatIntent = 'RAMMEN';
  }
  const obstacle = obstacleAvoidance(combatant, arena);
  if (obstacle) {
    direction = normalize(direction.x + obstacle.x * 2, direction.y + obstacle.y * 2);
  }

  const boundary = arenaBoundaryAvoidance(combatant, arena);
  if (boundary && combatant.tactic !== 'flee') {
    const steeringWeight = 1.8 + boundary.strength * 4.2;
    direction = normalize(
      direction.x + boundary.x * steeringWeight,
      direction.y + boundary.y * steeringWeight
    );
    targetSpeedFactor = Math.min(
      targetSpeedFactor,
      Math.max(0.38, 0.76 - boundary.strength * 0.34)
    );
  }

  const safety = evaluateSteeringSafety(combatant, {
    mines: Boolean(mineAvoidance),
    obstacle: Boolean(obstacle),
    boundary: Boolean(boundary),
    waypoint: false,
    cover: Boolean(cover),
    collision: false,
    detour: false,
  });
  const destination =
    ramDestinationAllowed(combatant, deliberateRam, Boolean(boundary)) ||
    (!mineAvoidance && !cover && !boundary)
      ? posture.destination
      : undefined;
  return { direction, targetSpeedFactor, ...safety, ...(destination ? { destination } : {}) };
}
