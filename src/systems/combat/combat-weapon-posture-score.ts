import { isSecurityDrone } from '../../core/security-drone';
import type { MutableCombatant, StrategicCombatArenaOptions } from './strategic-combat-types';
import { hasClearCombatShot } from './combat-line-of-sight';
import type { ShipWeaponProfile } from '../../core/ship-types';
import { clamp, wrapAngle } from './strategic-combat-geometry';
import { weaponInArc } from './combat-weapon-geometry';
import { effectiveWeaponCycleSeconds } from './combat-weapon-fire-control';

export type WeaponPostureGroup = {
  readonly focus: 'forward' | 'broadside' | 'turret';
  readonly facing?: 'port' | 'starboard';
};

export function weaponGroup(ship: MutableCombatant, index: number): WeaponPostureGroup | null {
  const weapon = ship.setup.weapons[index]?.weapon;
  if (!weapon) return null;
  if (isSecurityDrone(ship.setup.id)) return { focus: 'turret' };
  const facing = ship.setup.weaponMounts?.find((mount) => mount.slotIndex === index)?.facing;
  const mount =
    weapon.mount ??
    (weapon.family === 'railgun' || weapon.family === 'front_repeater'
      ? 'forward'
      : ['plasma_battery', 'ion_cannon', 'autocannon'].includes(weapon.family)
        ? 'broadside'
        : 'turret');
  if (mount === 'turret' || mount === 'guided') return { focus: 'turret' };
  if (mount === 'forward' && (!facing || facing === 'forward')) return { focus: 'forward' };
  if (mount === 'broadside') {
    return { focus: 'broadside', facing: facing === 'starboard' ? 'starboard' : 'port' };
  }
  return null;
}

function matches(a: WeaponPostureGroup, b: WeaponPostureGroup): boolean {
  return a.focus === b.focus && a.facing === b.facing;
}

export function aimedHeading(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  group: WeaponPostureGroup
): number {
  if (group.focus === 'turret') return ship.headingRadians;
  const bearing = Math.atan2(
    enemy.position.y - ship.position.y,
    enemy.position.x - ship.position.x
  );
  return group.focus === 'forward'
    ? bearing
    : bearing + (group.facing === 'starboard' ? -Math.PI / 2 : Math.PI / 2);
}

function damageRate(ship: MutableCombatant, profile: ShipWeaponProfile, shielded: boolean): number {
  const damage = shielded
    ? (profile.combatShieldDamage ?? profile.shieldDamage)
    : (profile.combatHullDamage ?? profile.hullDamage);
  const crewMultiplier = ship.setup.cycleTimeMultiplier ?? 1;
  const effectiveCycle = effectiveWeaponCycleSeconds(profile, crewMultiplier);
  return Math.max(0, damage) / effectiveCycle;
}

function coverageFactor(degrees: number): number {
  return 0.55 + 0.45 * clamp(degrees / 180, 0, 1);
}

export interface WeaponPostureScore {
  readonly firepower: number;
  readonly supportFirepower: number;
  readonly effectiveRange: number;
  readonly turnSeconds: number;
}

interface ScoredWeapon {
  readonly profile: ShipWeaponProfile;
  readonly primary: boolean;
  readonly weight: number;
}

/** Resolve legal firing arcs once for any proposed ship heading. */
function availableWeapons(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  group: WeaponPostureGroup,
  heading: number
): ScoredWeapon[] {
  const projected = { ...ship, headingRadians: heading };
  const shielded = enemy.shieldHp > 0;
  const result: ScoredWeapon[] = [];

  for (let index = 0; index < ship.setup.weapons.length; index += 1) {
    const profile = ship.setup.weapons[index]?.weapon;
    const installed = weaponGroup(ship, index);
    if (!profile || !installed || !weaponInArc(projected, enemy.position, index, profile)) {
      continue;
    }
    const mount = ship.setup.weaponMounts?.find((point) => point.slotIndex === index);
    const arc = isSecurityDrone(ship.setup.id)
      ? 360
      : Math.min(profile.arcDegrees ?? 360, mount?.arcDegrees ?? 360);
    const primary = matches(installed, group);
    if (!primary && installed.focus !== 'turret') continue;
    const rate = damageRate(ship, profile, shielded);
    const impact = shielded
      ? (profile.combatShieldDamage ?? profile.shieldDamage)
      : (profile.combatHullDamage ?? profile.hullDamage);
    // Value an imminent loaded salvo within the same tactical horizon as
    // sustained fire. A high-alpha railgun is worth aligning before it reloads,
    // rather than losing the finishing shot to an unrelated turret posture.
    const remaining = Math.max(0, ship.cooldowns[index] ?? 0);
    const readiness = clamp(1 - remaining / 8, 0.35, 1);
    const burst = (Math.max(0, impact) / 4) * readiness;
    // Universals remain fully operational while the bow turns toward a
    // broadside or frontal battery. Discounting them made a turret-only
    // heading look stronger than the very same turrets PLUS the side guns.
    const weight = (rate + burst) * coverageFactor(arc);
    if (weight > 0) result.push({ profile, primary, weight });
  }
  return result;
}

/** Calculate useful weapon damage at an exact distance, not a mean of gun ranges. */
function selectFiringEnvelope(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  available: readonly ScoredWeapon[]
): { readonly firepower: number; readonly supportFirepower: number; readonly range: number } {
  const primary = available.filter((entry) => entry.primary);
  const enemyRanges = enemy.setup.weapons.map((weapon) => weapon.weapon?.rangeMeters ?? 0);
  const enemyRange = Math.max(0, ...enemyRanges);
  const ownSpeed = ship.setup.combatSpeed ?? 120;
  const enemySpeed = enemy.setup.combatSpeed ?? 120;
  const mobility = ownSpeed / Math.max(65, enemySpeed);

  let bestRange = 0;
  let bestFirepower = 0;
  let bestSupport = 0;
  let bestScore = -Infinity;

  for (const candidate of primary) {
    const range = Math.max(180, candidate.profile.rangeMeters * 0.8);
    const firepower = available.reduce(
      (total, entry) => total + (entry.profile.rangeMeters >= range ? entry.weight : 0),
      0
    );
    const safety = range > enemyRange ? 1.12 : 1;
    const exposure = range < enemyRange && mobility < 0.95 ? 0.86 : 1;
    const score = firepower * safety * exposure * (1 + range / 12000);
    if (score > bestScore) {
      bestScore = score;
      bestRange = range;
      bestFirepower = firepower;
      bestSupport = available.reduce(
        (total, entry) =>
          total + (!entry.primary && entry.profile.rangeMeters >= range ? entry.weight : 0),
        0
      );
    }
  }
  return { firepower: bestFirepower, supportFirepower: bestSupport, range: bestRange };
}

/**
 * Score discrete, reachable firing envelopes instead of averaging dissimilar ranges.
 * A long railgun and a short repeater create two valid engagement distances.
 */
export function scoreWeaponPosture(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  group: WeaponPostureGroup
): WeaponPostureScore | null {
  const heading = aimedHeading(ship, enemy, group);
  const available = availableWeapons(ship, enemy, group, heading);
  if (!available.some((entry) => entry.primary)) return null;

  const envelope = selectFiringEnvelope(ship, enemy, available);
  const turning = Math.abs(wrapAngle(heading - ship.headingRadians));
  const turnRate = Math.max(0.25, ship.setup.turnRateRadiansPerSecond ?? 0.72);
  return {
    firepower: envelope.firepower,
    supportFirepower: envelope.supportFirepower,
    effectiveRange: envelope.range,
    turnSeconds: group.focus === 'turret' ? 0 : turning / turnRate,
  };
}

/** Project actual usable salvos after both turning and reloading, in seconds. */
export function projectedPostureDamage(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  group: WeaponPostureGroup,
  horizon: number,
  arena?: StrategicCombatArenaOptions
): number {
  if (ship.powerFault === 'weapons' || ship.powerFault === 'total') return 0;
  const heading = aimedHeading(ship, enemy, group);
  const turn = Math.abs(wrapAngle(heading - ship.headingRadians));
  const turnSeconds = turn / Math.max(0.25, ship.setup.turnRateRadiansPerSecond ?? 0.72);
  const projected = { ...ship, headingRadians: heading };
  const range = Math.hypot(ship.position.x - enemy.position.x, ship.position.y - enemy.position.y);
  return ship.setup.weapons.reduce((total, component, index) => {
    const profile = component.weapon;
    const installed = weaponGroup(ship, index);
    if (!profile || !installed || !matches(installed, group)) return total;
    if (range > profile.rangeMeters || !weaponInArc(projected, enemy.position, index, profile))
      return total;
    if (arena && !hasClearCombatShot(projected, enemy, index, arena)) return total;
    const ready = Math.max(turnSeconds, ship.cooldowns[index] ?? 0);
    if (ready > horizon) return total;
    const cycle = effectiveWeaponCycleSeconds(profile, ship.setup.cycleTimeMultiplier ?? 1);
    const damage =
      enemy.shieldHp > 0
        ? (profile.combatShieldDamage ?? profile.shieldDamage)
        : (profile.combatHullDamage ?? profile.hullDamage);
    const hit = clamp((ship.setup.hitChance ?? 0.75) - (enemy.setup.dodgeChance ?? 0), 0.2, 0.98);
    const multiplier = Math.max(0, ship.setup.damageMultiplier ?? 1);
    return (
      total + Math.max(0, damage) * hit * multiplier * (1 + Math.floor((horizon - ready) / cycle))
    );
  }, 0);
}

/** Best directional salvo plus independent turret support, shared by ram and boarding. */
export function projectedBestBatteryDamage(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  horizon: number,
  arena?: StrategicCombatArenaOptions
): number {
  return (
    Math.max(
      projectedPostureDamage(ship, enemy, { focus: 'forward' }, horizon, arena),
      projectedPostureDamage(ship, enemy, { focus: 'broadside', facing: 'port' }, horizon, arena),
      projectedPostureDamage(
        ship,
        enemy,
        { focus: 'broadside', facing: 'starboard' },
        horizon,
        arena
      )
    ) + projectedPostureDamage(ship, enemy, { focus: 'turret' }, horizon, arena)
  );
}

interface BatteryProjection {
  readonly damage: number;
  readonly ship: MutableCombatant;
}

/** Advance a temporary battery clock, including only guns that actually had a firing window. */
function projectBatteryStep(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  group: WeaponPostureGroup,
  seconds: number
): BatteryProjection {
  const heading = aimedHeading(ship, enemy, group);
  const turning = Math.abs(wrapAngle(heading - ship.headingRadians));
  const turnRate = Math.max(0.25, ship.setup.turnRateRadiansPerSecond ?? 0.72);
  const turnSeconds = turning / turnRate;
  const damage = projectedPostureDamage(ship, enemy, group, seconds);
  const range = Math.hypot(ship.position.x - enemy.position.x, ship.position.y - enemy.position.y);
  const cooldowns = ship.cooldowns.map((remaining, index) => {
    const installed = weaponGroup(ship, index);
    const profile = ship.setup.weapons[index]?.weapon;
    const unused = Math.max(0, remaining - seconds);
    if (!profile || !installed || !matches(installed, group) || damage <= 0) return unused;
    if (profile.rangeMeters < range) return unused;
    if (!weaponInArc({ ...ship, headingRadians: heading }, enemy.position, index, profile))
      return unused;
    const ready = Math.max(turnSeconds, remaining);
    if (ready > seconds) return unused;
    const cycle = effectiveWeaponCycleSeconds(profile, ship.setup.cycleTimeMultiplier ?? 1);
    const last = ready + Math.floor((seconds - ready) / cycle) * cycle;
    return Math.max(0, last + cycle - seconds);
  });
  const headingRadians =
    ship.headingRadians +
    Math.sign(wrapAngle(heading - ship.headingRadians)) * Math.min(turning, turnRate * seconds);
  return { damage, ship: { ...ship, headingRadians, cooldowns } };
}

/** Bounded three-stage lookahead: turn, fire, then re-evaluate the best next battery. */
export function projectedBatterySequence(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  first: WeaponPostureGroup,
  options: readonly WeaponPostureGroup[]
): number {
  const initial = projectBatteryStep(ship, enemy, first, 3);
  let best = 0;
  for (const second of options) {
    const next = projectBatteryStep(initial.ship, enemy, second, 3);
    const third = Math.max(
      0,
      ...options.map((group) => projectedPostureDamage(next.ship, enemy, group, 3))
    );
    best = Math.max(best, next.damage * 0.65 + third * 0.4);
  }
  return initial.damage + best;
}
