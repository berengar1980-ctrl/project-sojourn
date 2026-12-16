import { nativeWeaponDamage } from './combat-native-damage';
import { recordWeaponDamage, recordWeaponFired } from './combat-weapon-telemetry';
import type { ShipComponentDefinition } from '../../data/ships/ship-component-catalog';
import type {
  StrategicCombatRuntime,
  StrategicCombatSide,
  MutableCombatant,
  CombatBeamKind,
  CombatProjectileKind,
  MutableProjectile,
  CombatPoint,
  ShieldSegmentHit,
  StrategicCombatArenaOptions,
} from './strategic-combat-types';
import {
  combatShieldCenter,
  segmentShieldHit,
  neutralProjectileHit,
  neutralBeamHit,
  firstObstacleHit,
  applyDamage,
  projectileSpeed,
  projectileHullEntry,
  weaponVisualContact,
} from './strategic-combat-damage';
import {
  addRuntimeBeam,
  noteRuntimeImpact,
  recordRuntimeImpact,
  runtimeCombatant,
  runtimeEnemy,
} from './strategic-combat-runtime';
import { distance, clamp, weaponKind, normalize } from './strategic-combat-geometry';
import {
  advanceWeaponCooldowns,
  weaponCycleSeconds,
  FIRE_CONTROL_LOOKAHEAD_SECONDS,
  selectFireControlVolley,
  commitFireControlVolley,
} from './combat-weapon-fire-control';
import { segmentContact, weaponInArc, weaponMuzzle } from './combat-weapon-geometry';
import { ballisticInterceptPoint } from './combat-weapon-aim';
import { missedShotEnd } from './combat-miss-depth';
import { advanceProjectileDistance, projectileLaunchFlight } from './combat-projectile-flight';
import { hasClearCombatShot } from './combat-line-of-sight';
import {
  effectiveTargetSubsystem,
  engineShotAvailable,
  canEngagePreferredSubsystem,
} from './combat-subsystem-targeting';

function fireRuntimeInstantWeapon(
  runtime: StrategicCombatRuntime,
  side: StrategicCombatSide,
  source: MutableCombatant,
  target: MutableCombatant,
  weapon: ShipComponentDefinition,
  weaponIndex: number,
  kind: CombatBeamKind,
  hit: boolean,
  critical: boolean
): string {
  if (!weapon.weapon) return '';
  const muzzle = weaponMuzzle(source, weaponIndex);
  const center = combatShieldCenter(target);
  const aimCenter = target.shieldHp > 0 ? center : target.position;
  const targetPoint = hit ? aimCenter : missedShotEnd(muzzle, aimCenter);
  const shieldHit = hit ? segmentShieldHit(muzzle, targetPoint, target) : null;
  const beamEnd = shieldHit?.point ?? targetPoint;
  const { obstacles = [], asteroids } = runtime.arena;
  const obstacle = firstObstacleHit(muzzle, beamEnd, obstacles, asteroids);
  const targetSide: StrategicCombatSide = side === 'attacker' ? 'defender' : 'attacker';

  if (obstacle) {
    neutralBeamHit(obstacle.obstacle, weapon, source, critical, muzzle, runtime);
    addRuntimeBeam(runtime, side, kind, weapon.weapon.family, muzzle, obstacle.point, weaponIndex);
    noteRuntimeImpact(
      runtime,
      targetSide,
      'obstacle',
      0,
      obstacle.point,
      kind,
      weapon.weapon.family
    );
    return source.setup.name + ': ' + weapon.name + ' trifft Hindernis';
  }
  const visualEnd = hullVisualAim(runtime.beamSerial, muzzle, beamEnd, target.shieldHp);
  const contact = weaponVisualContact(muzzle, visualEnd, target, shieldHit);
  addRuntimeBeam(
    runtime,
    side,
    kind,
    weapon.weapon.family,
    muzzle,
    beamEnd,
    weaponIndex,
    !hit,
    contact
  );
  if (!hit) {
    noteRuntimeImpact(runtime, targetSide, 'miss', 0, targetPoint, kind, weapon.weapon.family);
    return source.setup.name + ': ' + weapon.name + ' verfehlt';
  }
  runtime.impactSerial += 1;
  const result = applyDamage(
    target,
    nativeWeaponDamage(weapon).shieldDamage,
    nativeWeaponDamage(weapon).hullDamage,
    source,
    critical,
    muzzle,
    'laser',
    runtime.impactSerial,
    shieldHit ?? undefined,
    effectiveTargetSubsystem(source, target),
    contact
  );
  recordWeaponDamage(source, weaponIndex, result.layer, result.damage, result.subsystem);
  recordRuntimeImpact(
    runtime,
    {
      serial: runtime.impactSerial,
      target: targetSide,
      layer: result.layer,
      ...(result.subsystem ? { subsystem: result.subsystem } : {}),
      damage: result.damage,
      position: { ...result.point },
      weaponKind: kind,
      weaponFamily: weapon.weapon.family,
    },
    contact
  );
  return (
    source.setup.name +
    ': ' +
    weapon.name +
    ' trifft ' +
    (result.layer === 'shield'
      ? 'Schild'
      : result.subsystem === 'engine'
        ? 'Triebwerk'
        : result.subsystem === 'tractor'
          ? 'Traktorstrahl'
          : 'Hülle') +
    ' -' +
    Math.round(result.damage)
  );
}

function fireRuntimeProjectileWeapon(
  runtime: StrategicCombatRuntime,
  side: StrategicCombatSide,
  source: MutableCombatant,
  target: MutableCombatant,
  weapon: ShipComponentDefinition,
  weaponIndex: number,
  kind: CombatProjectileKind,
  hit: boolean,
  critical: boolean
): string {
  if (!weapon.weapon) return '';
  const muzzle = weaponMuzzle(source, weaponIndex);
  const speed = projectileSpeed(kind);
  const aim =
    kind === 'missile'
      ? target.position
      : ballisticInterceptPoint(muzzle, target.position, target.velocity, speed);
  const targetPoint = hit ? aim : missedShotEnd(muzzle, aim);
  runtime.projectileSerial += 1;
  runtime.projectiles.push({
    id: runtime.projectileSerial,
    weaponIndex,
    owner: side,
    kind,
    family: weapon.weapon.family,
    origin: { ...muzzle },
    ...(kind === 'autocannon' ? { visualAim: { ...targetPoint } } : {}),
    position: { ...muzzle },
    direction: normalize(targetPoint.x - muzzle.x, targetPoint.y - muzzle.y),
    target: side === 'attacker' ? 'defender' : 'attacker',
    ...projectileLaunchFlight(kind, weapon.weapon.family, speed, distance(muzzle, targetPoint)),
    shieldDamage: hit ? nativeWeaponDamage(weapon).shieldDamage : 0,
    hullDamage: hit ? nativeWeaponDamage(weapon).hullDamage : 0,
    critical: hit && critical,
    targetSubsystem: effectiveTargetSubsystem(source, target),
    missed: !hit,
  });
  return source.setup.name + ': ' + weapon.name + ' abgefeuert' + (critical ? ' · KRITISCH' : '');
}

function fireRuntimeWeapon(
  runtime: StrategicCombatRuntime,
  side: StrategicCombatSide,
  source: MutableCombatant,
  target: MutableCombatant,
  weapon: ShipComponentDefinition,
  weaponIndex: number
): string {
  if (!weapon.weapon || distance(source.position, target.position) > weapon.weapon.rangeMeters) {
    return '';
  }
  const hitChance = clamp(source.setup.hitChance - target.setup.dodgeChance, 0.2, 0.98);
  const critical = runtime.random() < clamp(source.setup.criticalChance, 0, 0.5);
  const kind = weaponKind(weapon.weapon.family);
  const hit = runtime.random() <= hitChance;
  if (kind === 'laser' || kind === 'rail') {
    return fireRuntimeInstantWeapon(
      runtime,
      side,
      source,
      target,
      weapon,
      weaponIndex,
      kind,
      hit,
      critical
    );
  }
  return fireRuntimeProjectileWeapon(
    runtime,
    side,
    source,
    target,
    weapon,
    weaponIndex,
    kind,
    hit,
    critical
  );
}

/** Front mounts use the ordinary weapon launch and hit calculation. */
export function launchRuntimeWarningShot(
  runtime: StrategicCombatRuntime,
  side: StrategicCombatSide
): boolean {
  const source = runtimeCombatant(runtime, side);
  const target = runtimeEnemy(runtime, side);
  if (source.hullHp <= 0 || target.hullHp <= 0 || source.powerFault) return false;
  const volley: number[] = [];
  for (const [index, component] of source.setup.weapons.entries()) {
    const profile = component.weapon;
    const mount = source.setup.weaponMounts?.find((point) => point.slotIndex === index);
    if (!profile || mount?.facing !== 'forward') continue;
    if ((source.cooldowns[index] ?? 0) > 0) continue;
    if (!weaponInArc(source, target.position, index, profile)) continue;
    if (!hasClearCombatShot(source, target, index, runtime.arena)) continue;
    if (!fireRuntimeWeapon(runtime, side, source, target, component, index)) continue;
    source.cooldowns[index] = weaponCycleSeconds(profile, source.setup.cycleTimeMultiplier);
    recordWeaponFired(source, index, runtime.elapsedSeconds);
    volley.push(index);
  }
  if (!volley.length) return false;
  commitFireControlVolley(source, runtime.elapsedSeconds, volley);
  runtime.lastEvent = 'WARNSCHUSS';
  return true;
}

/** Shared, observational eligibility check; preserves the actual firing gate order. */
export function weaponCandidateBlockReason(
  source: MutableCombatant,
  target: MutableCombatant,
  component: ShipComponentDefinition,
  index: number,
  arena: StrategicCombatArenaOptions
):
  | 'no-weapon'
  | 'cooldown'
  | 'out-of-range'
  | 'subsystem'
  | 'outside-arc'
  | 'blocked-line-of-sight'
  | null {
  if (!component?.weapon) return 'no-weapon';
  if (!((source.cooldowns[index] ?? 0) <= FIRE_CONTROL_LOOKAHEAD_SECONDS)) return 'cooldown';
  if (!(distance(source.position, target.position) <= component.weapon.rangeMeters))
    return 'out-of-range';
  if (!canEngagePreferredSubsystem(source, target)) return 'subsystem';
  if (!weaponInArc(source, target.position, index, component.weapon)) return 'outside-arc';
  if (!hasClearCombatShot(source, target, index, arena)) return 'blocked-line-of-sight';
  return null;
}

export function advanceRuntimeWeapons(
  runtime: StrategicCombatRuntime,
  side: StrategicCombatSide,
  source: MutableCombatant,
  target: MutableCombatant,
  deltaSeconds: number
): void {
  advanceWeaponCooldowns(source, deltaSeconds);
  // Movement tactics own retreat; escape flight keeps its current heading.
  // Normal arc, range and obstruction checks below decide which weapons can
  // still land a shot without turning back toward the target.
  if (target.hullHp <= 0 || source.powerFault) return;

  const candidates = source.setup.weapons
    .map((component, index) => ({ component, index }))
    .filter(
      ({ component, index }) =>
        weaponCandidateBlockReason(source, target, component, index, runtime.arena) === null
    );
  const volley = selectFireControlVolley(source, target, candidates, runtime.elapsedSeconds);
  if (!volley.length) return;
  let launched = false;
  for (const index of volley) {
    if (target.hullHp <= 0) break;
    const component = source.setup.weapons[index]!;
    const event = fireRuntimeWeapon(runtime, side, source, target, component, index);
    if (!event) continue;
    source.cooldowns[index] = weaponCycleSeconds(
      component.weapon!,
      source.setup.cycleTimeMultiplier
    );
    runtime.lastEvent = event;
    recordWeaponFired(source, index, runtime.elapsedSeconds);
    launched = true;
  }
  if (launched) commitFireControlVolley(source, runtime.elapsedSeconds, volley);
}

function recordProjectileDamage(
  runtime: StrategicCombatRuntime,
  projectile: MutableProjectile,
  source: MutableCombatant,
  target: MutableCombatant,
  shieldHit: ShieldSegmentHit | undefined,
  contact: CombatPoint
): ReturnType<typeof applyDamage> {
  runtime.impactSerial += 1;
  const result = applyDamage(
    target,
    projectile.shieldDamage,
    projectile.hullDamage,
    source,
    projectile.critical,
    projectile.position,
    projectile.kind === 'missile' ? 'missile' : 'laser',
    runtime.impactSerial,
    shieldHit,
    projectile.targetSubsystem === 'engine' && !engineShotAvailable(projectile, target)
      ? 'hull'
      : (projectile.targetSubsystem ?? 'hull'),
    contact
  );
  const targetSide: StrategicCombatSide = projectile.owner === 'attacker' ? 'defender' : 'attacker';
  recordWeaponDamage(source, projectile.weaponIndex, result.layer, result.damage, result.subsystem);
  recordRuntimeImpact(
    runtime,
    {
      serial: runtime.impactSerial,
      target: targetSide,
      layer: result.layer,
      damage: result.damage,
      position: { ...result.point },
      weaponKind: projectile.kind,
      weaponFamily: projectile.family,
    },
    contact
  );
  return result;
}

function expireProjectile(
  runtime: StrategicCombatRuntime,
  projectile: MutableProjectile,
  index: number
): void {
  if (projectile.kind === 'missile') {
    runtime.impactSerial += 1;
    recordRuntimeImpact(runtime, {
      serial: runtime.impactSerial,
      target: projectile.target,
      layer: 'miss',
      damage: 0,
      position: { ...projectile.position },
      weaponKind: 'missile',
      weaponFamily: projectile.family,
    });
  }
  runtime.projectiles.splice(index, 1);
}

function projectileTargetHit(
  projectile: MutableProjectile,
  next: CombatPoint,
  target: MutableCombatant
): { shieldHit: ShieldSegmentHit | null; entry: number | null } {
  if (projectile.shieldDamage <= 0 && projectile.hullDamage <= 0)
    return { shieldHit: null, entry: null };
  const shieldHit = segmentShieldHit(projectile.position, next, target);
  return {
    shieldHit,
    entry: shieldHit?.t ?? projectileHullEntry(projectile.position, next, target),
  };
}

function completeProjectileHit(
  runtime: StrategicCombatRuntime,
  projectile: MutableProjectile,
  source: MutableCombatant,
  target: MutableCombatant,
  shieldHit: ShieldSegmentHit | null,
  contact: CombatPoint,
  index: number
): void {
  const result = recordProjectileDamage(
    runtime,
    projectile,
    source,
    target,
    shieldHit ?? undefined,
    contact
  );
  runtime.lastEvent =
    source.setup.name +
    ': ' +
    projectile.family.replaceAll('_', ' ') +
    (result.layer === 'shield' ? ' trifft Schild -' : ' trifft Hülle -') +
    Math.round(result.damage);
  runtime.projectiles.splice(index, 1);
}

function advanceRuntimeProjectile(
  runtime: StrategicCombatRuntime,
  projectile: MutableProjectile,
  index: number,
  deltaSeconds: number
): void {
  const source = runtimeCombatant(runtime, projectile.owner);
  const target = runtimeEnemy(runtime, projectile.owner);
  if (target.hullHp <= 0) {
    runtime.projectiles.splice(index, 1);
    return;
  }

  const dx = target.position.x - projectile.position.x;
  const dy = target.position.y - projectile.position.y;
  const step = advanceProjectileDistance(projectile, deltaSeconds);
  projectile.ttlSeconds -= deltaSeconds;
  if (projectile.kind === 'missile' && !projectile.missed) {
    const desired = Math.atan2(dy, dx);
    const current = Math.atan2(projectile.direction.y, projectile.direction.x);
    const error = Math.atan2(Math.sin(desired - current), Math.cos(desired - current));
    const turn = clamp(error, -0.85 * deltaSeconds, 0.85 * deltaSeconds);
    projectile.direction = { x: Math.cos(current + turn), y: Math.sin(current + turn) };
  }
  // Plasma bolts and autocannon slugs retain their launch vector.
  const next = {
    x: projectile.position.x + projectile.direction.x * step,
    y: projectile.position.y + projectile.direction.y * step,
  };
  const { shieldHit, entry: targetEntry } = projectileTargetHit(projectile, next, target);
  const obstacle = firstObstacleHit(
    projectile.position,
    next,
    runtime.arena.obstacles ?? [],
    runtime.arena.asteroids
  );

  if (obstacle && (targetEntry === null || obstacle.t < targetEntry)) {
    neutralProjectileHit(obstacle.obstacle, projectile, source, runtime);
    noteRuntimeImpact(
      runtime,
      projectile.owner === 'attacker' ? 'defender' : 'attacker',
      'obstacle',
      0,
      obstacle.point,
      projectile.kind,
      projectile.family
    );
    runtime.lastEvent =
      source.setup.name + ': ' + projectile.family.replaceAll('_', ' ') + ' trifft Hindernis';
    runtime.projectiles.splice(index, 1);
    return;
  }
  if (projectile.shieldDamage <= 0 && projectile.hullDamage <= 0) {
    projectile.position = next;
    if (projectile.ttlSeconds <= 0) expireProjectile(runtime, projectile, index);
    return;
  }
  if (targetEntry !== null) {
    const contact = shieldHit?.point ?? segmentContact(projectile.position, next, targetEntry);
    completeProjectileHit(runtime, projectile, source, target, shieldHit, contact, index);
    return;
  }
  projectile.position = next;
  if (
    projectile.kind === 'missile' &&
    !projectile.missed &&
    dx * projectile.direction.x + dy * projectile.direction.y < -55
  ) {
    // A torpedo that has overshot continues on its vector before detonating.
    projectile.missed = true;
    projectile.shieldDamage = 0;
    projectile.hullDamage = 0;
    projectile.ttlSeconds = Math.min(projectile.ttlSeconds, 0.65);
  }
  if (projectile.ttlSeconds <= 0) runtime.projectiles.splice(index, 1);
}

export function advanceRuntimeProjectiles(
  runtime: StrategicCombatRuntime,
  deltaSeconds: number
): void {
  for (let index = runtime.projectiles.length - 1; index >= 0; index -= 1) {
    advanceRuntimeProjectile(runtime, runtime.projectiles[index]!, index, deltaSeconds);
  }
}

/** Vary visual hull contact without changing the historical obstruction or damage ray. */
function hullVisualAim(serial: number, muzzle: CombatPoint, end: CombatPoint, shieldHp: number) {
  if (shieldHp > 0) return end;
  const bearing = Math.atan2(end.y - muzzle.y, end.x - muzzle.x);
  const spread = Math.sin((serial + 1) * 2.39996) * 9;
  return { x: end.x - Math.sin(bearing) * spread, y: end.y + Math.cos(bearing) * spread };
}
