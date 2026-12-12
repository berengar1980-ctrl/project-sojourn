import { isSecurityDrone } from '../../core/security-drone';
import type {
  CombatPoint,
  MutableCombatant,
  StrategicCombatArenaOptions,
} from './strategic-combat-types';
import { normalize, wrapAngle } from './strategic-combat-geometry';
import { weaponInArc } from './combat-weapon-geometry';
import { hasClearCombatShot } from './combat-line-of-sight';
import { mineBaitManeuver, pursuitManeuver } from './combat-tactical-maneuvers';
import { ramFlankTarget } from './combat-ram-targeting';
import {
  maneuverUtility,
  hostileArcDamage,
  preferredFlank,
  type CombatFlightIntent,
  type RegularOption,
} from './combat-maneuver-utility';
export type { CombatFlightIntent } from './combat-maneuver-utility';
import { asteroidCoverHeading } from './combat-asteroid-cover';

/** Do not turn back into the arena when the ship has reached its exit marker. */
function escapeGateDirection(
  ship: MutableCombatant,
  gate: CombatPoint,
  arena: StrategicCombatArenaOptions
): CombatPoint {
  const dx = gate.x - ship.position.x;
  const dy = gate.y - ship.position.y;
  if (Math.hypot(dx, dy) > 0.001) return normalize(dx, dy);
  const closest = Math.min(gate.x, arena.width - gate.x, gate.y, arena.height - gate.y);
  if (gate.x === closest) return { x: -1, y: 0 };
  if (arena.width - gate.x === closest) return { x: 1, y: 0 };
  return gate.y === closest ? { x: 0, y: -1 } : { x: 0, y: 1 };
}

/**
 * One independent flight intention per ship. No paired action/reaction table,
 * waypoint arrival or time-driven choreography. Flight uses existing physics.
 */
function continueCommittedPass(
  ship: MutableCombatant,
  range: number,
  dx: number,
  dy: number,
  dt: number
): CombatFlightIntent | null {
  const pass = ship.flightPass;
  if (!pass) return null;
  // Switching from shield breakers to hull batteries can change the required
  // broadside. An old committed lane must not keep steering the new gun away.
  if (
    pass.focus !== ship.strategy?.focus ||
    pass.broadsideFacing !== ship.strategy?.broadsideFacing
  ) {
    delete ship.flightPass;
    return null;
  }
  pass.ageSeconds += dt;
  pass.closestRange = Math.min(pass.closestRange, range);
  const along = dx * pass.direction.x + dy * pass.direction.y;
  const crossed = along < -70 && range > pass.closestRange + 90;
  const blocked = pass.ageSeconds > 14 && range < pass.startRange * 0.6;
  if (crossed || blocked || pass.ageSeconds >= 20) {
    delete ship.flightPass;
    return null;
  }
  return { kind: 'pass', direction: pass.direction, speedFactor: 0.92 };
}

/** A forward-gun passage starts only once the real weapon arc is aligned. */
function forwardPassReady(ship: MutableCombatant, enemy: MutableCombatant): boolean {
  if (ship.strategy?.focus !== 'forward') return true;
  const dx = enemy.position.x - ship.position.x;
  const dy = enemy.position.y - ship.position.y;
  const error = Math.abs(wrapAngle(Math.atan2(dy, dx) - ship.headingRadians));
  if (!Number.isFinite(error) || error > 0.25) return false;

  for (let index = 0; index < ship.setup.weapons.length; index += 1) {
    const weapon = ship.setup.weapons[index]?.weapon;
    if (!weapon) continue;
    const mount = ship.setup.weaponMounts?.find((point) => point.slotIndex === index);
    const fixedGun = weapon.mount === 'forward' || weapon.family === 'railgun';
    const frontMount = !mount?.facing || mount.facing === 'forward';
    if (!fixedGun || !frontMount) continue;
    if (!weaponInArc(ship, enemy.position, index, weapon)) return false;
  }
  return true;
}

/** Check whether any mounted weapon can currently fire along an unblocked corridor. */
function clearFiringLane(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  range: number,
  arena: StrategicCombatArenaOptions
): boolean {
  if (!arena.obstacles?.length) return true;
  return ship.setup.weapons.some(
    (component, index) =>
      component.weapon &&
      range <= component.weapon.rangeMeters &&
      hasClearCombatShot(ship, enemy, index, arena)
  );
}

/**
 * A broadside passage may only start after its CHOSEN side can fire.
 * A ready turret on the opposite arc is not evidence that a side gun
 * is aligned. The heading is prepared by the regular posture controller.
 */
function preferredBroadsideAligned(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  range: number,
  arena: StrategicCombatArenaOptions
): boolean {
  if (ship.strategy?.focus !== 'broadside') return true;
  const facing = ship.strategy.broadsideFacing;
  return ship.setup.weapons.some((component, index) => {
    const weapon = component.weapon;
    const mount = ship.setup.weaponMounts?.find((point) => point.slotIndex === index);
    return (
      weapon?.mount === 'broadside' &&
      mount?.facing === facing &&
      range <= weapon.rangeMeters &&
      weaponInArc(ship, enemy.position, index, weapon) &&
      (!arena.obstacles?.length || hasClearCombatShot(ship, enemy, index, arena))
    );
  });
}

function readyForAttackPass(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  range: number,
  desiredRange: number,
  toward: CombatPoint,
  firingLane: boolean,
  arena: StrategicCombatArenaOptions
): boolean {
  // The second AI planner starts four seconds later; unplanned ships may
  // approach but cannot lock in an unarmed twenty-second attack passage.
  if (!ship.strategy || !firingLane || ship.subsystems.engine <= 0) return false;
  // Forward guns may commit from their wider true firing envelope. Waiting
  // for the closer optimal range stalled passes after conserving opening boost.
  const passRangeFactor = ship.strategy.focus === 'forward' ? 1.35 : 1.12;
  if (range > desiredRange * passRangeFactor) return false;
  if (!preferredBroadsideAligned(ship, enemy, range, arena)) return false;
  const relativeX = ship.velocity.x - enemy.velocity.x;
  const relativeY = ship.velocity.y - enemy.velocity.y;
  const closing = relativeX * toward.x + relativeY * toward.y;
  // A front-gun ship with a clear aligned shot may start a passage from rest
  // rather than wait forever for speed it cannot build while orbiting.
  const momentumReady = ship.strategy.focus === 'forward' || closing > 14;
  return momentumReady && forwardPassReady(ship, enemy);
}

/** Fix a destination beyond the enemy so asteroid routing can complete the passage. */
function beginAttackPass(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  arena: StrategicCombatArenaOptions,
  range: number,
  side: CombatPoint
): CombatFlightIntent {
  const dx = enemy.position.x - ship.position.x;
  const dy = enemy.position.y - ship.position.y;
  const shipSpeed = Math.max(65, ship.setup.combatSpeed ?? 120);
  const lead = Math.min(1.2, (range / shipSpeed) * 0.2);
  const broadside = ship.strategy?.focus === 'broadside';
  // Once a side gun is aimed, fly tangentially instead of cutting across the
  // opponent. Opposite port/starboard plans independently yield parallel tracks.
  // The small radial correction preserves useful firing range without an orbit.
  const toward = normalize(dx, dy);
  const rangeError = (range - (ship.strategy?.desiredRange ?? range)) / Math.max(1, range);
  const radial = Math.max(-0.18, Math.min(0.18, rangeError));
  const direction = broadside
    ? normalize(side.x + toward.x * radial, side.y + toward.y * radial)
    : normalize(
        dx + enemy.velocity.x * lead + side.x * Math.min(250, range * 0.36),
        dy + enemy.velocity.y * lead + side.y * Math.min(250, range * 0.36)
      );
  const overshoot = Math.min(700, Math.max(350, range * 0.7));
  const waypointOrigin = broadside ? ship.position : enemy.position;
  ship.flightPass = {
    direction,
    ...(ship.strategy ? { focus: ship.strategy.focus } : {}),
    ...(ship.strategy?.broadsideFacing ? { broadsideFacing: ship.strategy.broadsideFacing } : {}),
    destination: {
      x: Math.max(160, Math.min(arena.width - 160, waypointOrigin.x + direction.x * overshoot)),
      y: Math.max(160, Math.min(arena.height - 160, waypointOrigin.y + direction.y * overshoot)),
    },
    startRange: range,
    closestRange: range,
    ageSeconds: 0,
  };
  return { kind: 'pass', direction, speedFactor: 0.92 };
}

function droneNeedsClearShot(ship: MutableCombatant, range: number, firingLane: boolean): boolean {
  return (
    !firingLane &&
    isSecurityDrone(ship.setup.id) &&
    ship.setup.weapons.some((weapon) => (weapon.weapon?.rangeMeters ?? 0) >= range)
  );
}

function stalledCloseEncounter(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  range: number,
  toward: CombatPoint
): boolean {
  const separating =
    (enemy.velocity.x - ship.velocity.x) * toward.x +
    (enemy.velocity.y - ship.velocity.y) * toward.y;
  return range < 155 && separating < 12 && enemy.tactic !== 'flee';
}

function coolingUnderFire(ship: MutableCombatant, enemy: MutableCombatant, range: number): boolean {
  if (!ship.strategy || ship.strategy.kind === 'tractor_lock' || ship.tactic === 'minefield')
    return false;
  const own = ship.setup.weapons ?? [];
  const usable = own.filter((part) => part.weapon && part.weapon.rangeMeters >= range);
  if (!usable.length) return false;
  if (
    own.some(
      (part, index) =>
        part.weapon && range <= part.weapon.rangeMeters && (ship.cooldowns?.[index] ?? 0) < 2.5
    )
  )
    return false;
  return (enemy.setup.weapons ?? []).some(
    (part, index) =>
      part.weapon &&
      range <= part.weapon.rangeMeters &&
      (enemy.cooldowns?.[index] ?? 0) < 0.75 &&
      weaponInArc(enemy, ship.position, index, part.weapon)
  );
}

function extendIntent(away: CombatPoint, side: CombatPoint): CombatFlightIntent {
  return {
    kind: 'extend',
    direction: normalize(away.x + side.x * 0.4, away.y + side.y * 0.4),
    speedFactor: 0.88,
  };
}

interface RegularGeometry {
  readonly range: number;
  readonly desiredRange: number;
  readonly toward: CombatPoint;
  readonly away: CombatPoint;
  readonly side: CombatPoint;
  readonly firingLane: boolean;
}

function attackOptions(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  arena: StrategicCombatArenaOptions,
  geometry: RegularGeometry
): RegularOption[] {
  const { range, desiredRange, toward, away, side, firingLane } = geometry;
  const destination = {
    x: enemy.position.x + enemy.velocity.x * 0.6,
    y: enemy.position.y + enemy.velocity.y * 0.6,
  };
  const options: RegularOption[] = [
    {
      label: 'approach',
      baseline: 1,
      intent: {
        kind: 'intercept',
        direction: normalize(destination.x - ship.position.x, destination.y - ship.position.y),
        destination,
        speedFactor: 0.95,
      },
    },
  ];
  if (readyForAttackPass(ship, enemy, range, desiredRange, toward, firingLane, arena)) {
    const copy = { ...ship };
    const intent = beginAttackPass(copy, enemy, arena, range, side);
    options.push({ label: 'pass', intent, baseline: 1.3 });
  }
  if (range < desiredRange * 1.2 && firingLane && ship.strategy?.focus !== 'forward') {
    const radial = Math.max(-0.55, Math.min(0.55, (range - desiredRange) / desiredRange));
    options.push({
      label: 'orbit',
      baseline: 1.2,
      intent: {
        kind: 'intercept',
        direction: normalize(side.x + toward.x * radial, side.y + toward.y * radial),
        speedFactor: 0.75,
      },
    });
  }
  if (range < desiredRange * 1.15 && coolingUnderFire(ship, enemy, range)) {
    options.push({ label: 'extend', baseline: 1.4, intent: extendIntent(away, side) });
  }
  return appendDefensiveOptions(ship, enemy, arena, geometry, options);
}

function appendDefensiveOptions(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  arena: StrategicCombatArenaOptions,
  geometry: RegularGeometry,
  options: RegularOption[]
): RegularOption[] {
  if (!ship.setup.weapons?.some((part) => part.weapon) || !ship.strategy || !enemy.setup)
    return options;
  const { range, desiredRange, side, toward, away, firingLane } = geometry;
  if (firingLane && range < desiredRange * 1.3 && hostileArcDamage(enemy, ship, arena, 2) > 0) {
    options.push({
      label: 'flank',
      baseline: 1.08,
      intent: {
        kind: 'intercept',
        direction: preferredFlank(ship, enemy, side, toward, desiredRange, arena),
        speedFactor: 0.85,
      },
    });
    if (!options.some((option) => option.label === 'extend')) {
      options.push({ label: 'extend', baseline: 0.9, intent: extendIntent(away, side) });
    }
  }
  const vulnerable = ship.hullHp < ship.hullMaxHp * 0.65;
  const depletedShield = ship.shieldMaxHp > 0 && ship.shieldHp <= ship.shieldMaxHp * 0.4;
  const seekCover = vulnerable || depletedShield || ship.strategy.focus === 'turret';
  const cover = seekCover ? asteroidCoverHeading(ship, enemy, arena, true) : null;
  if (cover) {
    options.push({
      label: 'cover',
      baseline: 1.1,
      intent: { kind: 'cover', direction: cover, speedFactor: 0.85 },
    });
  }
  return options;
}

function preferredAttackIntent(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  arena: StrategicCombatArenaOptions,
  geometry: RegularGeometry,
  options: readonly RegularOption[]
): CombatFlightIntent | null {
  const passReady = options.some((option) => option.label === 'pass');
  const cooling = coolingUnderFire(ship, enemy, geometry.range);
  const defensive =
    ship.shieldHp <= (ship.shieldMaxHp ?? 0) * 0.4 &&
    hostileArcDamage(enemy, ship, arena, 2) > Math.max(1, ship.hullHp + ship.shieldHp) * 0.18;
  const forward = ship.strategy?.focus === 'forward';
  const opposedBroadsides =
    ship.strategy?.focus === 'broadside' &&
    enemy.strategy?.focus === 'broadside' &&
    ship.strategy.broadsideFacing !== enemy.strategy.broadsideFacing;
  const canCommit = !cooling && !defensive;
  // Preserve aligned bow attacks and opposed parallel broadside passages.
  if (passReady && canCommit && (forward || opposedBroadsides)) {
    delete ship.regularManeuver;
    return beginAttackPass(ship, enemy, arena, geometry.range, geometry.side);
  }
  // Healthy bow ships acquire a firing lane before choosing another lateral tactic.
  if (arena.obstacles?.length && forward && canCommit && ship.hullHp >= ship.hullMaxHp * 0.65) {
    ship.regularManeuver = { label: 'approach', remaining: 0 };
    return options[0]!.intent;
  }
  return null;
}

function selectRegularManeuver(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  arena: StrategicCombatArenaOptions,
  geometry: RegularGeometry,
  dt: number
): CombatFlightIntent {
  const options = attackOptions(ship, enemy, arena, geometry);
  // Preserve the established behavior for unarmed actors and test fixtures.
  const armed =
    ship.setup.weapons?.some((part) => part.weapon) && Boolean(enemy.setup) && !!ship.cooldowns;
  const previous = ship.regularManeuver;
  const preferred = preferredAttackIntent(ship, enemy, arena, geometry, options);
  if (preferred) return preferred;
  const remaining = Math.max(0, (previous?.remaining ?? 0) - dt);
  const retained =
    armed && remaining > 0 ? options.find((option) => option.label === previous?.label) : null;
  const selected =
    retained ??
    options.reduce((best, option) => {
      const score = (candidate: RegularOption) =>
        armed
          ? maneuverUtility(ship, enemy, candidate, options, geometry.desiredRange, arena)
          : candidate.baseline;
      return score(option) > score(best) ? option : best;
    });
  ship.regularManeuver = { label: selected.label, remaining: retained ? remaining : 1 };
  return selected.label === 'pass'
    ? beginAttackPass(ship, enemy, arena, geometry.range, geometry.side)
    : selected.intent;
}

export function chooseCombatFlightIntent(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  desiredRange: number,
  arena: StrategicCombatArenaOptions,
  deltaSeconds: number,
  deliberateRam: boolean
): CombatFlightIntent {
  const dx = enemy.position.x - ship.position.x;
  const dy = enemy.position.y - ship.position.y;
  const range = Math.max(1, Math.hypot(dx, dy));
  const toward = normalize(dx, dy);
  const away = { x: -toward.x, y: -toward.y };
  const starboard =
    ship.strategy?.focus === 'broadside' && ship.strategy.broadsideFacing === 'starboard';
  const orbitSign = starboard ? -1 : 1;
  const side = { x: -toward.y * orbitSign, y: toward.x * orbitSign };

  // An orbit is useful only when a mounted gun has a clear firing lane.
  const firingLane = clearFiringLane(ship, enemy, range, arena);

  if (ship.tactic === 'flee') {
    delete ship.flightPass;
    const exit = ship.escapeGate ?? arena.exitPoint;
    let direction = away;
    if (exit) direction = escapeGateDirection(ship, exit, arena);
    return { kind: 'escape', direction, speedFactor: 1 };
  }
  if (deliberateRam) {
    delete ship.flightPass;
    const destination = ramFlankTarget(ship, enemy, deltaSeconds);
    return {
      kind: 'ram',
      destination,
      direction: normalize(destination.x - ship.position.x, destination.y - ship.position.y),
      speedFactor: 1,
    };
  }
  if (stalledCloseEncounter(ship, enemy, range, toward)) {
    delete ship.flightPass;
    return extendIntent(away, side);
  }
  if (droneNeedsClearShot(ship, range, firingLane)) {
    delete ship.flightPass;
    return {
      kind: 'intercept',
      direction: normalize(side.x + toward.x * 0.2, side.y + toward.y * 0.2),
      speedFactor: 0.75,
    };
  }
  const pursuing = pursuitManeuver(ship, enemy);
  if (pursuing) {
    delete ship.flightPass;
    return {
      kind: 'pursuit',
      direction: pursuing.direction,
      ...(pursuing.destination ? { destination: pursuing.destination } : {}),
      speedFactor: pursuing.speedFactor,
    };
  }
  const minefield = mineBaitManeuver(ship, enemy);
  if (minefield) {
    delete ship.flightPass;
    return {
      kind: 'minefield',
      direction: minefield.direction,
      speedFactor: minefield.speedFactor,
    };
  }

  const ongoingPass = continueCommittedPass(ship, range, dx, dy, deltaSeconds);
  if (ongoingPass) return ongoingPass;

  // A ship inside its minimum useful firing envelope must not be ordered
  // towards the enemy by a separate forward-weapon alignment rule.
  if (range < Math.max(155, desiredRange * 0.62)) {
    return extendIntent(away, side);
  }

  return selectRegularManeuver(
    ship,
    enemy,
    arena,
    { range, desiredRange, toward, away, side, firingLane },
    deltaSeconds
  );
}
