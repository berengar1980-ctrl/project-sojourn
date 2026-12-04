import type {
  MutableCombatant,
  StrategicCombatArenaOptions,
  CombatPoint,
  StrategicCombatRuntime,
  StrategicCombatSide,
} from './strategic-combat-types';
import {
  projectTetherRadialVelocity,
  relativeVelocity,
  tetherAxis,
} from '../../core/tether-geometry';
import { firstObstacleHit } from './strategic-combat-damage';

// A sustained link can stretch ten percent past its acquisition range.
const TRACTOR_RELEASE_FACTOR = 1.1;

export function hasClearTractorPath(
  from: CombatPoint,
  to: CombatPoint,
  arena?: StrategicCombatArenaOptions
): boolean {
  const rocks = arena?.asteroids ?? [];
  const blockers = (arena?.obstacles ?? []).filter(
    (body) => !body.id.startsWith('ship:') && !arena?.fieldWorld?.removedIds.has(body.id)
  );
  const known = new Set(blockers.map((body) => body.id));
  for (const rock of rocks) {
    if (known.has(rock.id) || arena?.fieldWorld?.removedIds.has(rock.id)) continue;
    blockers.push({
      id: rock.id,
      position: rock.position,
      radius: rock.collisionRadius ?? rock.radius,
    });
  }
  return firstObstacleHit(from, to, blockers, rocks) === null;
}

export function tractorWithinReleaseRange(
  target: MutableCombatant,
  source: MutableCombatant
): boolean {
  const reach = source.setup.tractorRangeMeters ?? 0;
  return (
    reach > 0 &&
    tetherAxis(target.position, source.position).distance <= reach * TRACTOR_RELEASE_FACTOR
  );
}

/** Sustained interdiction is a pursuit decision, not a passive proximity effect. */
export function isTractorLocked(
  target: MutableCombatant,
  source: MutableCombatant,
  arena?: StrategicCombatArenaOptions
): boolean {
  const range = source.setup.tractorRangeMeters ?? 0;
  const reach =
    target.tractorLockSourceId === source.setup.id ? range * TRACTOR_RELEASE_FACTOR : range;
  return (
    target.tactic === 'flee' &&
    target.hullHp > 0 &&
    source.tactic !== 'flee' &&
    target.shieldHp <= 0 &&
    source.hullHp > 0 &&
    source.subsystems.tractor > 0 &&
    source.powerFault !== 'total' &&
    reach > 0 &&
    tetherAxis(target.position, source.position).distance <= reach &&
    hasClearTractorPath(source.position, target.position, arena)
  );
}

/** Only the physical actor tick commits acquisition and release. Snapshots are observational. */
export function updateTractorLock(
  target: MutableCombatant,
  source: MutableCombatant,
  arena: StrategicCombatArenaOptions
): boolean {
  const locked = isTractorLocked(target, source, arena);
  if (locked) target.tractorLockSourceId = source.setup.id;
  else delete target.tractorLockSourceId;
  return locked;
}

function tractorPulseRange(ship: MutableCombatant, enemy: MutableCombatant): number {
  const range = ship.setup.tractorRangeMeters ?? 0;
  return ship.powerFault === 'total' ||
    ship.shieldHp > 0 ||
    ship.subsystems.tractor <= 0 ||
    enemy.hullHp <= 0
    ? 0
    : range;
}

/** A limited tractor pulse disrupts a nearby target without teleporting it. */
export function pulseCombatTractor(
  runtime: StrategicCombatRuntime,
  side: StrategicCombatSide,
  ship: MutableCombatant,
  enemy: MutableCombatant,
  dt: number
): void {
  ship.tractorPulseCooldown = Math.max(0, (ship.tractorPulseCooldown ?? 0) - dt);
  const range = tractorPulseRange(ship, enemy);
  if (range <= 0) return;
  const tether = tetherAxis(ship.position, enemy.position);
  const separation = tether.distance;
  if (separation < 130 || separation > range || (ship.tractorPulseCooldown ?? 0) > 0) return;
  // A fleeing ship can repel a close pursuer; a chasing ship brakes a departing target.
  const away = tether.normal;
  const radial = projectTetherRadialVelocity(
    relativeVelocity(ship.velocity, enemy.velocity),
    tether
  );
  const repel =
    (ship.tactic === 'flee' || ship.hullHp < ship.hullMaxHp * 0.4) &&
    radial < -18 &&
    separation < Math.min(350, range);
  const intercept = ship.tactic !== 'flee' && radial > 18;
  if (!repel && !intercept) return;
  if (!hasClearTractorPath(ship.position, enemy.position, runtime.arena)) return;
  ship.tractorPulseCooldown = 6;
  const impulse = Math.min(22, Math.max(6, Math.abs(radial) * 0.18));
  const sign = repel ? 1 : -1;
  enemy.velocity.x += away.x * impulse * sign;
  enemy.velocity.y += away.y * impulse * sign;
  enemy.tractorThreatenedUntil = runtime.elapsedSeconds + 12;
  runtime.beamSerial += 1;
  runtime.beams.push({
    id: runtime.beamSerial,
    owner: side,
    kind: 'tractor',
    tractorMotion: repel ? 'push' : 'pull',
    family: 'pulse_laser',
    origin: { ...ship.position },
    end: { ...enemy.position },
    weaponIndex: -1,
    ttlSeconds: 0.38,
    maxTtlSeconds: 0.38,
  });
  runtime.combatLog.push({
    timeSeconds: Number(runtime.elapsedSeconds.toFixed(2)),
    side,
    event: 'action',
    detail:
      (repel ? 'TRAKTORIMPULS ABWEHR' : 'TRAKTORIMPULS ABFANGEN') +
      ' · Radialtempo um ' +
      impulse.toFixed(0) +
      ' m/s verändert',
  });
  runtime.lastEvent = ship.setup.name + ': TRAKTORIMPULS';
  ship.combatIntent = 'TRAKTORIMPULS';
}
