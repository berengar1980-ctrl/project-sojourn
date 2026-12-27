import type {
  CombatPoint,
  MutableCombatant,
  StrategicCombatArenaOptions,
} from './strategic-combat-types';
import { projectedPostureDamage, type WeaponPostureGroup } from './combat-weapon-posture-score';
import { effectiveWeaponCycleSeconds } from './combat-weapon-fire-control';
import { weaponInArc } from './combat-weapon-geometry';
import { hasClearCombatShot } from './combat-line-of-sight';
import { directionalHullDamage } from './strategic-combat-damage';
import { clamp, normalize, rotate } from './strategic-combat-geometry';

export type RegularManeuverLabel = 'approach' | 'orbit' | 'pass' | 'extend' | 'flank' | 'cover';

export interface CombatFlightIntent {
  readonly kind:
    | 'escape'
    | 'ram'
    | 'pursuit'
    | 'minefield'
    | 'intercept'
    | 'pass'
    | 'extend'
    | 'cover'
    | 'boarding';
  readonly direction: CombatPoint;
  readonly speedFactor: number;
  readonly destination?: CombatPoint;
}

export interface RegularOption {
  readonly label: RegularManeuverLabel;
  readonly intent: CombatFlightIntent;
  readonly baseline: number;
}

function armoredDamage(target: MutableCombatant, damage: number, position: CombatPoint): number {
  const result = directionalHullDamage(target, damage, position);
  return Number.isFinite(result) ? result : damage;
}

/** Threat from actual firing arcs, not from an instantly rotated enemy. */
export function hostileArcDamage(
  source: MutableCombatant,
  target: MutableCombatant,
  arena: StrategicCombatArenaOptions,
  seconds: number,
  forecastClock?: { readyAt: number[]; startsAt: number }
): number {
  if (source.powerFault || !source.setup?.weapons?.length) return 0;
  const range = Math.hypot(
    source.position.x - target.position.x,
    source.position.y - target.position.y
  );
  return source.setup.weapons.reduce((total, part, index) => {
    const gun = part.weapon;
    const ready = Math.max(
      0,
      forecastClock
        ? (forecastClock.readyAt[index] ?? 0) - forecastClock.startsAt
        : (source.cooldowns?.[index] ?? 0)
    );
    if (!gun || ready > seconds || gun.rangeMeters < range) return total;
    if (!weaponInArc(source, target.position, index, gun)) return total;
    if (!hasClearCombatShot(source, target, index, arena)) return total;
    const damage =
      target.shieldHp > 0
        ? (gun.combatShieldDamage ?? gun.shieldDamage)
        : armoredDamage(target, gun.combatHullDamage ?? gun.hullDamage, source.position);
    const cycle = effectiveWeaponCycleSeconds(gun, source.setup.cycleTimeMultiplier ?? 1);
    const hit = clamp(
      (source.setup.hitChance ?? 0.75) - (target.setup.dodgeChance ?? 0),
      0.2,
      0.98
    );
    const multiplier = Math.max(0, source.setup.damageMultiplier ?? 1);
    const shots = 1 + Math.floor((seconds - ready) / cycle);
    if (forecastClock)
      forecastClock.readyAt[index] = forecastClock.startsAt + ready + shots * cycle;
    return total + Math.max(0, damage) * hit * multiplier * shots;
  }, 0);
}

function projectedActor(
  ship: MutableCombatant,
  direction: CombatPoint,
  speed: number,
  seconds: number
): MutableCombatant {
  const acceleration = Math.max(12, ship.setup.accelerationMetersPerSecond2 ?? 34);
  const dx = direction.x * speed - ship.velocity.x;
  const dy = direction.y * speed - ship.velocity.y;
  const change = Math.hypot(dx, dy);
  const factor = change > 0 ? Math.min(1, (acceleration * seconds) / change) : 0;
  const velocity = { x: ship.velocity.x + dx * factor, y: ship.velocity.y + dy * factor };
  return {
    ...ship,
    velocity,
    position: {
      x: ship.position.x + ((ship.velocity.x + velocity.x) * seconds) / 2,
      y: ship.position.y + ((ship.velocity.y + velocity.y) * seconds) / 2,
    },
    cooldowns: (ship.cooldowns ?? []).map((remaining) => Math.max(0, remaining - seconds)),
  };
}

function tacticDamage(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  arena: StrategicCombatArenaOptions
): number {
  if (!ship.setup.weapons?.length) return 0;
  const primary: WeaponPostureGroup =
    ship.strategy?.focus === 'broadside'
      ? { focus: 'broadside', facing: ship.strategy.broadsideFacing ?? 'port' }
      : { focus: ship.strategy?.focus === 'forward' ? 'forward' : 'turret' };
  const main = projectedPostureDamage(ship, enemy, primary, 2, arena);
  const support =
    primary.focus === 'turret'
      ? 0
      : projectedPostureDamage(ship, enemy, { focus: 'turret' }, 2, arena);
  const damage = main + support;
  return enemy.shieldHp > 0 ? damage : armoredDamage(enemy, damage, ship.position);
}

function positionValue(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  desired: number,
  arena: StrategicCombatArenaOptions
): number {
  const range = Math.hypot(ship.position.x - enemy.position.x, ship.position.y - enemy.position.y);
  const error = Math.abs(range - desired) / Math.max(180, desired);
  const danger = range < Math.max(155, desired * 0.45) ? 2 : 0;
  const own = tacticDamage(ship, enemy, arena);
  const hostile = hostileArcDamage(enemy, ship, arena, 2);
  const health = Math.max(1, (ship.hullHp ?? 100) + (ship.shieldHp ?? 0));
  const targetHealth = Math.max(1, (enemy.hullHp ?? 100) + (enemy.shieldHp ?? 0));
  const edge = Math.min(
    ship.position.x,
    ship.position.y,
    arena.width - ship.position.x,
    arena.height - ship.position.y
  );
  const boundary = edge < 120 ? 1 : 0;
  return -error * 0.45 - danger - boundary + (own / targetHealth) * 2 - hostile / health;
}

function forecast(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  option: RegularOption,
  desired: number,
  arena: StrategicCombatArenaOptions
) {
  const speed = (ship.setup.combatSpeed ?? 120) * option.intent.speedFactor;
  const future = projectedActor(ship, option.intent.direction, speed, 2);
  const target = projectedActor(
    enemy,
    normalize(enemy.velocity.x, enemy.velocity.y),
    Math.hypot(enemy.velocity.x, enemy.velocity.y),
    2
  );
  return { future, target, value: positionValue(future, target, desired, arena) };
}

/** Choose the side that exposes fewer enemy guns and a weaker armor facing. */
export function preferredFlank(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  side: CombatPoint,
  toward: CombatPoint,
  desired: number,
  arena: StrategicCombatArenaOptions
): CombatPoint {
  const directions = [1, -1].map((sign) =>
    normalize(side.x * sign + toward.x * 0.1, side.y * sign + toward.y * 0.1)
  );
  const score = (direction: CombatPoint) =>
    forecast(
      ship,
      enemy,
      { label: 'flank', baseline: 1, intent: { kind: 'intercept', direction, speedFactor: 0.85 } },
      desired,
      arena
    ).value;
  return score(directions[0]!) >= score(directions[1]!) ? directions[0]! : directions[1]!;
}

function followupOption(
  option: RegularOption,
  ship: MutableCombatant,
  enemy: MutableCombatant,
  future: MutableCombatant,
  target: MutableCombatant
): RegularOption {
  // Committed passes and cover positions are fixed in the world. The other
  // tactical intents follow the changing bearing, not a stale flight vector.
  if (option.label === 'pass' || option.label === 'cover') return option;
  const before = Math.atan2(enemy.position.y - ship.position.y, enemy.position.x - ship.position.x);
  const after = Math.atan2(
    target.position.y - future.position.y,
    target.position.x - future.position.x
  );
  return {
    ...option,
    intent: { ...option.intent, direction: rotate(option.intent.direction, after - before) },
  };
}

/** Bounded receding-horizon choice. Only the first live intent is sent to navigation. */
export function maneuverUtility(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  option: RegularOption,
  options: readonly RegularOption[],
  desired: number,
  arena: StrategicCombatArenaOptions
): number {
  const first = forecast(ship, enemy, option, desired, arena);
  const next = Math.max(
    ...options.map((candidate) => {
      const adapted = followupOption(candidate, ship, enemy, first.future, first.target);
      const follow = forecast(first.future, first.target, adapted, desired, arena);
      return follow.value + candidate.baseline * 0.2;
    })
  );
  return option.baseline + first.value + next * 0.35;
}
