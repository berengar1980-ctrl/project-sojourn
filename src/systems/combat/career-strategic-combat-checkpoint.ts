import type {
  StrategicCombatRuntime,
  StrategicCombatantSetup,
  CareerStrategicCombatCheckpoint,
} from './strategic-combat-types';
import { cloneCareerJson, type CareerJson } from '../persistence/career-save-contract';

export type { CareerStrategicCombatCheckpoint } from './strategic-combat-types';

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function finite(value: unknown, minimum = 0): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= minimum;
}

function validPoint(value: unknown): boolean {
  return record(value) && finite(value.x, -Infinity) && finite(value.y, -Infinity);
}

function validFlightCommand(value: unknown): boolean {
  if (!record(value)) return false;
  switch (value.kind) {
    case 'coast':
    case 'brake':
      return true;
    case 'turn':
      return finite(value.heading, -Infinity);
    case 'drive':
      return finite(value.heading, -Infinity) && finite(value.speed);
    case 'translate':
      return validPoint(value.direction) && finite(value.speed);
    case 'turn-translate':
      if (!finite(value.heading, -Infinity)) return false;
      return validPoint(value.direction) && finite(value.speed);
    default:
      return false;
  }
}

function validNavigationPlan(value: unknown): boolean {
  if (!record(value) || !record(value.maneuver)) return false;
  const maneuver = value.maneuver;
  const valid =
    maneuver.kind === 'sequence'
      ? validFlightCommand(maneuver.first) &&
        validFlightCommand(maneuver.second) &&
        finite(maneuver.switchSeconds)
      : validFlightCommand(maneuver);
  return (
    valid &&
    typeof value.safe === 'boolean' &&
    finite(value.durationSeconds) &&
    (value.contactSeconds === undefined || finite(value.contactSeconds)) &&
    Array.isArray(value.trajectory) &&
    value.trajectory.length <= 122 &&
    value.trajectory.every(validPoint)
  );
}

function validNavigationCheckpoint(value: unknown): boolean {
  if (value === undefined) return true;
  return (
    record(value) &&
    finite(value.elapsed) &&
    finite(value.checks) &&
    Number.isSafeInteger(value.checks) &&
    finite(value.stall) &&
    finite(value.escapeAge) &&
    typeof value.waiting === 'boolean' &&
    (value.escape === undefined || validPoint(value.escape)) &&
    (value.plan === undefined || validNavigationPlan(value.plan))
  );
}

function validTacticalClock(value: Record<string, unknown>): boolean {
  if (value.nextWeaponReviewAt !== undefined && !finite(value.nextWeaponReviewAt)) return false;
  if (value.nextBoardingReviewAt !== undefined && !finite(value.nextBoardingReviewAt)) return false;
  if (value.ramCooldownSeconds !== undefined && !finite(value.ramCooldownSeconds)) return false;
  const approach = value.boardingApproach;
  if (
    approach !== undefined &&
    (!record(approach) || typeof approach.targetId !== 'string' || !finite(approach.startedAt))
  )
    return false;
  const maneuver = value.regularManeuver;
  if (maneuver === undefined) return true;
  return (
    record(maneuver) &&
    ['approach', 'orbit', 'pass', 'extend', 'flank', 'cover'].includes(String(maneuver.label)) &&
    finite(maneuver.remaining)
  );
}

function validCombatant(value: unknown, setup: StrategicCombatantSetup): boolean {
  if (!record(value) || 'setup' in value || !record(value.position)) return false;
  if (!record(value.subsystems)) return false;
  if (!validCombatVelocity(value)) return false;
  if (!validNavigationCheckpoint(value.navigationCheckpoint) || !validTacticalClock(value))
    return false;
  if (value.navigationOrder !== undefined && typeof value.navigationOrder !== 'string')
    return false;
  if (!Array.isArray(value.cooldowns) || value.cooldowns.length !== setup.weapons.length) {
    return false;
  }
  return (
    value.cooldowns.every((time) => finite(time)) &&
    finite(value.position.x, -Infinity) &&
    finite(value.position.y, -Infinity) &&
    validCombatHealth(value) &&
    typeof value.tactic === 'string' &&
    (value.tractorLockSourceId === undefined ||
      (typeof value.tractorLockSourceId === 'string' && value.tractorLockSourceId.length > 0))
  );
}

function validCombatHealth(value: Record<string, unknown>): boolean {
  return (
    finite(value.hullHp) &&
    finite(value.shieldHp) &&
    finite(value.hullMaxHp, 1) &&
    finite(value.shieldMaxHp) &&
    value.hullHp <= value.hullMaxHp &&
    value.shieldHp <= value.shieldMaxHp
  );
}

function validCombatVelocity(value: Record<string, unknown>): boolean {
  if (record(value.velocity))
    return finite(value.velocity.x, -Infinity) && finite(value.velocity.y, -Infinity);
  return finite(value.headingRadians, -Infinity) && finite(value.speed);
}

function validVolley(value: unknown) {
  if (
    !record(value) ||
    typeof value.sourceId !== 'string' ||
    typeof value.targetId !== 'string' ||
    value.sourceId === value.targetId ||
    !validPoint(value.aim)
  )
    return false;
  const side = value.owner;
  if (side !== 'attacker' && side !== 'defender') return false;
  const owned = (item: unknown) => record(item) && item.owner === side && validPoint(item.position);
  return (
    Array.isArray(value.projectiles) &&
    value.projectiles.every(
      (p) =>
        owned(p) &&
        validPoint(p.origin) &&
        validPoint(p.direction) &&
        finite(p.ttlSeconds) &&
        finite(p.speed) &&
        finite(p.shieldDamage) &&
        finite(p.hullDamage)
    ) &&
    Array.isArray(value.mines) &&
    value.mines.every(
      (m) =>
        owned(m) && record(m.definition) && finite(m.armedSeconds) && finite(m.pursuitRemaining)
    ) &&
    Array.isArray(value.thrownAsteroids) &&
    value.thrownAsteroids.every(
      (r) =>
        owned(r) &&
        r.phase === 'flight' &&
        finite(r.ageSeconds) &&
        validPoint(r.origin) &&
        validPoint(r.velocity)
    )
  );
}
function validWinner(winner: unknown) {
  return winner === null || winner === 'attacker' || winner === 'defender' || winner === 'draw';
}
function validRuntime(value: Record<string, unknown>): boolean {
  return (
    finite(value.elapsedSeconds) &&
    (value.pending === undefined ||
      (Array.isArray(value.pending) && value.pending.every(validVolley))) &&
    Array.isArray(value.projectiles) &&
    Array.isArray(value.beams) &&
    Array.isArray(value.mines) &&
    Array.isArray(value.thrownAsteroids) &&
    Array.isArray(value.combatLog) &&
    Array.isArray(value.recentImpacts) &&
    record(value.grappleUsed) &&
    record(value.arena) &&
    finite(value.projectileSerial) &&
    finite(value.beamSerial) &&
    finite(value.mineSerial) &&
    finite(value.impactSerial) &&
    validWinner(value.winner) &&
    (value.boardingInitiator === null ||
      value.boardingInitiator === 'attacker' ||
      value.boardingInitiator === 'defender')
  );
}

/** Include RNG progress and every authoritative flight/weapon field. */
export function captureCareerStrategicCombat(
  runtime: StrategicCombatRuntime
): CareerStrategicCombatCheckpoint {
  const { random: _random, attacker, defender, arena, ...rest } = runtime;
  const { fieldWorld: _transientFieldWorld, ...savedArena } = arena;
  const { setup: _attackerSetup, ...attackerState } = attacker;
  const { setup: _defenderSetup, ...defenderState } = defender;
  const serialized = JSON.parse(
    JSON.stringify({
      ...rest,
      arena: savedArena,
      attacker: attackerState,
      defender: defenderState,
    })
  ) as Record<string, CareerJson>;
  return {
    version: 1,
    seed: runtime.seed,
    randomCalls: runtime.randomCalls,
    attackerId: attacker.setup.id,
    defenderId: defender.setup.id,
    runtime: cloneCareerJson(serialized),
  };
}

export function stageCareerStrategicCombat(
  candidate: unknown,
  attacker: StrategicCombatantSetup,
  defender: StrategicCombatantSetup
): CareerStrategicCombatCheckpoint {
  const saved = cloneCareerJson(candidate);
  if (
    !record(saved) ||
    saved.version !== 1 ||
    !finite(saved.seed) ||
    !Number.isSafeInteger(saved.seed) ||
    !finite(saved.randomCalls) ||
    !Number.isSafeInteger(saved.randomCalls) ||
    saved.randomCalls > 2_000_000 ||
    saved.attackerId !== attacker.id ||
    saved.defenderId !== defender.id ||
    !record(saved.runtime) ||
    !validRuntime(saved.runtime) ||
    !validCombatant(saved.runtime.attacker, attacker) ||
    !validCombatant(saved.runtime.defender, defender)
  ) {
    throw new Error('Invalid or incompatible combat runtime checkpoint');
  }
  return saved as unknown as CareerStrategicCombatCheckpoint;
}
