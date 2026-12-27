import { activateCombatBoost, stopCombatBoost, updateCombatBoost } from './combat-boost-control';
import {
  advanceManualFlight,
  manualFlightInput,
  type ManualFlightInput,
} from '../navigation/manual-flight-control';
import { isUncrewedDrone } from '../../core/security-drone';
import { resolveCombatAsteroidContacts } from './combat-asteroid-contacts';
import type { AsteroidImpactClaim } from './field-contact-authority';
import { updateTractorLock } from './combat-tractor-pulse';
import { usefulRamAttempt } from './combat-ram-opportunity';
import { advancePowerlessDrift, combatFlightAuthority } from './combat-power-service';
import { chooseCombatFlightIntent } from './combat-flight-intent';
import {
  combatSpacingPreference,
  combatNavigationOrder,
  spacingKindForIntent,
  type SpacingKind,
} from './combat-spacing-policy';
import { boardingApproachIntent } from './combat-boarding-approach';
import { steerCombatRoute } from './combat-route-steering';
export { mineDetection, avoidDetectedMine } from './combat-route-steering';
import { updateStandardCombatBoost } from './combat-standard-boost';
import { combatManeuver, clearCombatTractorAnchor } from './combat-inertial-thrust';
import { InertialNavigationRuntime } from '../navigation/inertial-navigation-runtime';
import type { InertialPlanningBudget } from '../navigation/inertial-planning-budget';
import {
  advanceShipBoostRamp,
  flightAngleDelta,
  shipFlightBounds,
} from '../../core/ship-flight-physics';
import { preferredRange } from './combat-tactic-choice';
export { updateAiTactic } from './combat-tactic-choice';

import type {
  MutableCombatant,
  StrategicCombatArenaOptions,
  CombatPoint,
  StrategicCombatSide,
  MutableMine,
} from './strategic-combat-types';

import {
  EDGE_PADDING,
  normalize,
  DEFAULT_TURN_RATE,
  DEFAULT_ACCELERATION,
} from './strategic-combat-geometry';

export function resolveArenaObstacles(
  combatant: MutableCombatant,
  arena: StrategicCombatArenaOptions,
  claimImpact?: AsteroidImpactClaim
): void {
  resolveCombatAsteroidContacts(combatant, arena, claimImpact);
}

export { resolveCombatantCollision } from './combat-contact-response';

/**
 * Heavy side guns dictate the preferred heading, while the main movement
 * routine remains responsible for thrust, inertia and obstacle avoidance.
 */
function broadsideSteering(
  combatant: MutableCombatant,
  enemy: MutableCombatant,
  range: number,
  dx: number,
  dy: number
): CombatPoint | null {
  if (combatant.tactic === 'flee') return null;
  if (combatant.strategy && combatant.strategy.focus !== 'broadside') return null;
  const sideGun = combatant.setup.weapons
    .map((weapon, index) => ({ weapon, index }))
    .filter(
      (entry) =>
        entry.weapon.weapon?.mount === 'broadside' &&
        range <= entry.weapon.weapon.rangeMeters * 1.2 &&
        (!combatant.strategy?.broadsideFacing ||
          combatant.setup.weaponMounts?.find((mount) => mount.slotIndex === entry.index)?.facing ===
            combatant.strategy.broadsideFacing)
    )
    .sort((a, b) =>
      enemy.shieldHp > 0
        ? (b.weapon.weapon?.shieldDamage ?? 0) - (a.weapon.weapon?.shieldDamage ?? 0)
        : (b.weapon.weapon?.hullDamage ?? 0) - (a.weapon.weapon?.hullDamage ?? 0)
    )[0];
  if (!sideGun) return null;
  const facing = combatant.setup.weaponMounts?.find(
    (mount) => mount.slotIndex === sideGun.index
  )?.facing;
  const heading =
    Math.atan2(dy, dx) +
    (facing === 'starboard' ? -Math.PI / 2 : facing === 'port' ? Math.PI / 2 : 0);
  return { x: Math.cos(heading), y: Math.sin(heading) };
}

/**
 * Fixed forward guns can track the enemy while the ship still travels along
 * its independently chosen pass. Using RCS for that separation preserves inertia.
 */
function forwardWeaponSteering(
  combatant: MutableCombatant,
  range: number,
  toward: CombatPoint
): CombatPoint | null {
  if (combatant.tactic === 'flee' || combatant.strategy?.focus !== 'forward') return null;
  const forwardRange = Math.max(
    0,
    ...combatant.setup.weapons.flatMap((component, index) => {
      if (component.weapon?.mount !== 'forward') return [];
      const mount = combatant.setup.weaponMounts?.find((entry) => entry.slotIndex === index);
      if (mount?.facing && mount.facing !== 'forward') return [];
      return [component.weapon.rangeMeters];
    })
  );
  // Keep front guns tracking while the ship uses independent RCS for translation.
  if (forwardRange <= 0 || range < 155) return null;
  return toward;
}

const commandClocks = new WeakMap<MutableCombatant, InertialNavigationRuntime>();

function commandClock(ship: MutableCombatant): InertialNavigationRuntime {
  let runtime = commandClocks.get(ship);
  if (!runtime) {
    runtime = new InertialNavigationRuntime();
    commandClocks.set(ship, runtime);
    if (ship.navigationCheckpoint) runtime.restoreState(ship.navigationCheckpoint);
  }
  return runtime;
}

function combatFlightObstacles(
  enemy: MutableCombatant,
  arena: StrategicCombatArenaOptions,
  deliberateRam: boolean
) {
  const otherShield = enemy.setup.shieldGeometry;
  const obstacles = [...(arena.obstacles ?? [])];
  if (!deliberateRam && enemy.hullHp > 0) {
    obstacles.push({
      id: 'ship:' + enemy.setup.id,
      position: enemy.position,
      radius: Math.max(otherShield?.radiusX ?? 30, otherShield?.radiusY ?? 30),
      velocity: enemy.velocity,
    });
  }
  return obstacles;
}

function combatFlightPerformance(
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

function combatNavigationGoal(
  combatant: MutableCombatant,
  enemy: MutableCombatant,
  arena: StrategicCombatArenaOptions,
  headingDirection: CombatPoint,
  strafeDirection: CombatPoint | undefined,
  deliberateRam: boolean,
  intendedDestination: CombatPoint | undefined
) {
  const padding = arena.useFieldBounds ? 0 : EDGE_PADDING;
  const bounds = shipFlightBounds(arena.width, arena.height, padding);
  const travel = strafeDirection ?? headingDirection;
  const direction = normalize(travel.x, travel.y);
  const obstacles =
    enemy === combatant
      ? [...(arena.obstacles ?? [])]
      : combatFlightObstacles(enemy, arena, deliberateRam);
  const destination =
    combatant.tactic === 'flee' ? (combatant.escapeGate ?? arena.exitPoint) : intendedDestination;
  const target = destination ?? {
    x: Math.max(bounds.left, Math.min(bounds.right, combatant.position.x + direction.x * 700)),
    y: Math.max(bounds.top, Math.min(bounds.bottom, combatant.position.y + direction.y * 700)),
  };
  return { target, obstacles, bounds };
}

function combatNavigationPolicy(
  combatant: MutableCombatant,
  enemy: MutableCombatant,
  deliberateRam: boolean
) {
  const committedImpact = deliberateRam && combatant.ramApproach?.phase === 'impact';
  return {
    ...(committedImpact ? { committedImpact: true } : {}),
    ...(combatant.tactic === 'flee' || (deliberateRam && (enemy.ramApproach || committedImpact))
      ? { preferForwardTravel: true }
      : {}),
  };
}

export function performCombatThrust(
  combatant: MutableCombatant,
  enemy: MutableCombatant,
  deltaSeconds: number,
  arena: StrategicCombatArenaOptions,
  headingDirection: CombatPoint,
  targetSpeedFactor: number,
  strafeDirection?: CombatPoint,
  claimImpact?: AsteroidImpactClaim,
  budget?: InertialPlanningBudget,
  deliberateRam = false,
  intendedDestination?: CombatPoint,
  spacingKind?: SpacingKind
): void {
  const { target, obstacles, bounds } = combatNavigationGoal(
    combatant,
    enemy,
    arena,
    headingDirection,
    strafeDirection,
    deliberateRam,
    intendedDestination
  );
  const shield = combatant.setup.shieldGeometry;
  const navigationPolicy = combatNavigationPolicy(combatant, enemy, deliberateRam);
  const tractorLocked = updateTractorLock(combatant, enemy, arena);
  const preference = spacingKind
    ? combatSpacingPreference({
        ship: combatant,
        enemy,
        arena,
        desiredRange: combatant.strategy?.desiredRange ?? preferredRange(combatant),
        kind: spacingKind,
        speedFactor: targetSpeedFactor,
        travel: normalize(target.x - combatant.position.x, target.y - combatant.position.y),
      })
    : undefined;
  const order = combatNavigationOrder(
    combatant,
    deliberateRam,
    preference ? spacingKind : undefined
  );
  const previousOrder = combatant.navigationOrder;
  const changed = previousOrder !== undefined && previousOrder !== order;
  combatant.navigationOrder = order;
  const clock = commandClock(combatant);
  if (changed || !combatant.navigationCheckpoint) clock.reset();
  clock.advance(
    {
      ship: combatant,
      target: targetSpeedFactor > 0 ? target : combatant.position,
      performance: combatFlightPerformance(combatant, arena, tractorLocked),
      obstacles,
      clearance: Math.max(shield?.radiusX ?? 30, shield?.radiusY ?? 30),
      bounds,
      adaptiveSearch: true,
      speedFactor: targetSpeedFactor,
      continuousFlight: targetSpeedFactor > 0 && combatant.tactic !== 'flee',
      ...navigationPolicy,
      ...(preference
        ? { preference }
        : strafeDirection
          ? { preferredHeading: Math.atan2(headingDirection.y, headingDirection.x) }
          : {}),
    },
    deltaSeconds,
    changed ? undefined : budget
  );
  combatant.navigationCheckpoint = clock.exportState();
  resolveArenaObstacles(combatant, arena, claimImpact);
}

interface WeaponPostureInput {
  readonly combatant: MutableCombatant;
  readonly enemy: MutableCombatant;
  readonly range: number;
  readonly desired: number;
  readonly toward: CombatPoint;
  readonly travel: CombatPoint;
  readonly canAim: boolean;
  readonly deliberateRam: boolean;
}

/** One owner chooses the bow orientation without replacing the travel vector. */
function chooseWeaponPosture(input: WeaponPostureInput): {
  readonly heading: CombatPoint;
  readonly strafe?: CombatPoint;
} {
  const { combatant, enemy, range, desired, toward, travel } = input;
  if (
    !input.canAim ||
    input.deliberateRam ||
    isUncrewedDrone(combatant.setup.id, combatant.setup.shipId)
  )
    return { heading: travel };

  const dx = enemy.position.x - combatant.position.x;
  const dy = enemy.position.y - combatant.position.y;
  const broadside = broadsideSteering(combatant, enemy, range, dx, dy);
  const broadsideReady = broadside && range >= Math.max(155, desired * 0.66);
  if (broadsideReady) return { heading: broadside, strafe: travel };

  // A flyby retains weapon aim while RCS handles the travel vector.
  const forward = forwardWeaponSteering(combatant, range, toward);
  return forward ? { heading: forward, strafe: travel } : { heading: travel };
}

function stopDestroyedCombatant(combatant: MutableCombatant): void {
  delete combatant.tractorLockSourceId;
  delete combatant.cruiseThrust;
  delete combatant.lateralCruiseThrust;
  combatant.velocity.x = 0;
  combatant.velocity.y = 0;
  combatant.turnRateRadiansPerSecond = 0;
  combatant.angularThrust = 0;
}

export function movePowerlessCombatant(
  combatant: MutableCombatant,
  enemy: MutableCombatant,
  arena: StrategicCombatArenaOptions,
  deltaSeconds: number,
  claimImpact?: AsteroidImpactClaim
): void {
  commandClocks.delete(combatant);
  delete combatant.navigationCheckpoint;
  delete combatant.navigationOrder;
  updateTractorLock(combatant, enemy, arena);
  combatant.boostActive = false;
  combatant.combatIntent = 'ENERGIEAUSFALL';
  advancePowerlessDrift(combatant, arena, deltaSeconds);
  resolveArenaObstacles(combatant, arena, claimImpact);
}

function advanceRamTacticalCooldown(ship: MutableCombatant, dt: number): void {
  if (ship.ramCooldownSeconds !== undefined) {
    ship.ramCooldownSeconds = Math.max(0, ship.ramCooldownSeconds - dt);
    if (ship.ramCooldownSeconds === 0) delete ship.ramCooldownSeconds;
  }
  if ((ship.ramApproach?.failedAttempts ?? 0) < 2) return;
  ship.ramCooldownSeconds = ship.setup.weapons.some((part) => part.weapon) ? 35 : 12;
  delete ship.ramApproach;
}

function recordMovementIntent(
  combatant: MutableCombatant,
  kind: ReturnType<typeof chooseCombatFlightIntent>['kind']
): void {
  if (kind === 'boarding') combatant.combatIntent = 'ENTERANFLUG';
  if (kind === 'pass') combatant.combatIntent = 'ANGRIFFSPASSAGE';
  if (kind === 'extend') combatant.combatIntent = 'ABSTAND GEWINNEN';
}

function advanceManualCombatFlight(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  input: ManualFlightInput,
  arena: StrategicCombatArenaOptions,
  dt: number,
  claimImpact?: AsteroidImpactClaim
): void {
  commandClocks.delete(ship);
  delete ship.navigationCheckpoint;
  delete ship.navigationOrder;
  delete ship.ramApproach;
  delete ship.flightPass;
  const tractorLocked = updateTractorLock(ship, enemy, arena);
  if (input.boost && input.forward > 0 && !input.brake) activateCombatBoost(ship);
  else stopCombatBoost(ship);
  updateCombatBoost(ship, dt);
  advanceShipBoostRamp(ship, dt);
  advanceManualFlight(
    ship,
    input,
    combatFlightPerformance(ship, arena, tractorLocked),
    shipFlightBounds(arena.width, arena.height, arena.useFieldBounds ? 0 : EDGE_PADDING),
    dt
  );
  resolveArenaObstacles(ship, arena, claimImpact);
}

export function moveCombatant(
  combatant: MutableCombatant,
  enemy: MutableCombatant,
  side: StrategicCombatSide,
  deltaSeconds: number,
  arena: StrategicCombatArenaOptions,
  activeMines: readonly MutableMine[],
  claimImpact?: AsteroidImpactClaim,
  budget?: InertialPlanningBudget,
  grappleActive = false
): void {
  clearCombatTractorAnchor(combatant);
  if (combatant.hullHp <= 0) {
    stopDestroyedCombatant(combatant);
    return;
  }

  const dx = enemy.position.x - combatant.position.x;
  const dy = enemy.position.y - combatant.position.y;
  const range = Math.max(1, Math.hypot(dx, dy));
  const toward = normalize(dx, dy);
  const desired = combatant.strategy?.desiredRange ?? preferredRange(combatant);
  if (combatant.powerFault === 'total') {
    movePowerlessCombatant(combatant, enemy, arena, deltaSeconds, claimImpact);
    return;
  }
  advanceRamTacticalCooldown(combatant, deltaSeconds);
  const manual = manualFlightInput(combatant);
  if (manual) {
    advanceManualCombatFlight(combatant, enemy, manual, arena, deltaSeconds, claimImpact);
    return;
  }
  const approach = grappleActive ? null : boardingApproachIntent(combatant, enemy);
  const deliberateRam = !grappleActive && !approach && usefulRamAttempt(combatant, enemy);
  if (!deliberateRam) delete combatant.ramApproach;
  const intent =
    approach ??
    chooseCombatFlightIntent(combatant, enemy, desired, arena, deltaSeconds, deliberateRam);
  recordMovementIntent(combatant, intent.kind);

  const steering = steerCombatRoute(
    combatant,
    enemy,
    side,
    deltaSeconds,
    arena,
    activeMines,
    toward,
    deliberateRam,
    {
      direction: intent.direction,
      targetSpeedFactor: intent.speedFactor,
      intentKind: intent.kind,
      ...(intent.destination ? { destination: intent.destination } : {}),
    }
  );
  const { direction, targetSpeedFactor } = steering;

  const posture = chooseWeaponPosture({
    combatant,
    enemy,
    range,
    desired,
    toward,
    travel: direction,
    canAim: steering.canAim,
    deliberateRam,
  });
  const headingDirection = posture.heading;
  const headingError = flightAngleDelta(
    combatant.headingRadians,
    Math.atan2(direction.y, direction.x)
  );
  const escapeStrafe = combatant.tactic === 'flee' && Math.abs(headingError) > 0.65;
  updateStandardCombatBoost(
    combatant,
    enemy,
    headingDirection,
    range,
    desired,
    targetSpeedFactor,
    deliberateRam,
    steering.clear,
    deltaSeconds
  );
  performCombatThrust(
    combatant,
    enemy,
    deltaSeconds,
    arena,
    headingDirection,
    targetSpeedFactor,
    escapeStrafe ? direction : posture.strafe,
    claimImpact,
    budget,
    deliberateRam,
    steering.destination ??
      (intent.kind === 'pass' && steering.clear ? combatant.flightPass?.destination : undefined),
    spacingKindForIntent(intent.kind, steering.clear)
  );
}
