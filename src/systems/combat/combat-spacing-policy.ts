import type { ShipFlightBounds, ShipFlightPerformance } from '../../core/ship-flight-physics';
import {
  advanceFlightManeuver,
  FLIGHT_FORECAST_STEP_SECONDS,
  detachedFlightPerformance,
} from '../navigation/inertial-maneuver-planner';
import { ramExposure, ramKineticDamage } from './combat-ram-risk';
import { shipContact } from './combat-ship-contact-geometry';
import { directionalHullDamage } from './strategic-combat-damage';
import type { FlightCommand } from '../../core/inertial-navigation-types';
import type {
  FlightForecastSample,
  FlightManeuverPreference,
} from '../navigation/inertial-maneuver-planner';
import type { MutableCombatant, StrategicCombatArenaOptions } from './strategic-combat-types';
import { hostileArcDamage } from './combat-maneuver-utility';
import {
  combatInterceptSeconds,
  crossingLane,
  predictedCombatPosition,
  usefulMineCorridor,
} from './combat-tactical-maneuvers';
import { aimedHeading, weaponGroup, type WeaponPostureGroup } from './combat-weapon-posture-score';
import { weaponInArc } from './combat-weapon-geometry';
import { hasClearCombatShot } from './combat-line-of-sight';
import { normalize } from './strategic-combat-geometry';

export type SpacingKind = 'extend' | 'escape' | 'engage' | 'minefield';

export function spacingKindForIntent(kind: string, clear: boolean): SpacingKind | undefined {
  if (!clear || kind === 'ram' || kind === 'boarding') return undefined;
  if (kind === 'escape' || kind === 'extend' || kind === 'minefield') return kind;
  return 'engage';
}

interface SpacingInput {
  readonly ship: MutableCombatant;
  readonly enemy: MutableCombatant;
  readonly arena: StrategicCombatArenaOptions;
  readonly desiredRange: number;
  readonly kind?: SpacingKind | undefined;
  readonly ramThreat?: RamThreat | undefined;
  readonly speedFactor: number;
  readonly travel?: { x: number; y: number };
}

interface RamThreat {
  readonly performance: ShipFlightPerformance;
  readonly bounds: ShipFlightBounds;
}

/** Only an actual committed charge near enough to intercept changes the order. */
export function incomingRamThreat(ship: MutableCombatant, enemy: MutableCombatant): boolean {
  if (ship === enemy || enemy.hullHp <= 0 || enemy.ramApproach?.phase !== 'impact') return false;
  const { distance, required } = shipContact(ship, enemy);
  const ownSpeed = Math.hypot(ship.velocity.x, ship.velocity.y);
  const enemySpeed = Math.max(
    Math.hypot(enemy.velocity.x, enemy.velocity.y),
    Math.max(65, enemy.setup.combatSpeed ?? 120) * (enemy.boostActive ? 1.65 : 1)
  );
  return distance - required <= (ownSpeed + enemySpeed) * 4.5;
}

/** Use the actual flight integrator to forecast a powered, velocity-led charge,
 * once per preference evaluation. The attacker itself is never mutated. */
function ramForecast(input: SpacingInput) {
  const { ship, enemy, ramThreat } = input;
  if (!ramThreat) return undefined;
  const trial = { ...enemy, position: { ...enemy.position }, velocity: { ...enemy.velocity } };
  const performance = detachedFlightPerformance(ramThreat.performance);
  const target = predictedCombatPosition(ship, combatInterceptSeconds(enemy, ship, 2));
  const command: FlightCommand = {
    kind: 'drive',
    heading: Math.atan2(target.y - enemy.position.y, target.x - enemy.position.x),
    speed: performance.combatSpeed,
  };
  const frames: MutableCombatant[] = [
    { ...trial, position: { ...trial.position }, velocity: { ...trial.velocity } },
  ];
  // Same integration step as normal command forecasts. Cache the samples for
  // all candidate evaluations instead of running a second search for the enemy.
  const at = (seconds: number): MutableCombatant => {
    const index = Math.round(seconds / FLIGHT_FORECAST_STEP_SECONDS);
    while (frames.length <= index) {
      advanceFlightManeuver(
        trial,
        command,
        performance,
        FLIGHT_FORECAST_STEP_SECONDS,
        ramThreat.bounds
      );
      frames.push({ ...trial, position: { ...trial.position }, velocity: { ...trial.velocity } });
    }
    return frames[index]!;
  };
  return at;
}

/** Risk grows with predicted closing speed and time to the actual contact
 * envelope. A clear crossing is preferred; if contact is imminent the same
 * directional damage law used by live impacts values the protected bow. */
function ramRisk(ours: MutableCombatant, theirs: MutableCombatant): number {
  const { distance, required, normal } = shipContact(ours, theirs);
  const closing =
    (ours.velocity.x - theirs.velocity.x) * normal.x +
    (ours.velocity.y - theirs.velocity.y) * normal.y;
  if (closing <= 0) return 0;
  const timeToContact = Math.max(0, distance - required) / closing;
  const urgency = Math.max(0, 1 - timeToContact / 2.5);
  const damage = ramKineticDamage(closing) * ramExposure(ours, normal.x, normal.y);
  const shield = Math.min(ours.shieldHp, damage);
  const hull = directionalHullDamage(ours, damage - shield, theirs.position);
  return urgency * (damage / 90 + hull / health(ours));
}

function separation(a: MutableCombatant, b: MutableCombatant): number {
  return Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y);
}

function health(ship: MutableCombatant): number {
  return Math.max(1, ship.shieldHp + ship.hullHp);
}

function weaponReach(ship: MutableCombatant): number {
  return Math.max(0, ...ship.setup.weapons.map((part) => part.weapon?.rangeMeters ?? 0));
}

function escapeUnderThreat(input: SpacingInput): boolean {
  const { ship, enemy } = input;
  return separation(ship, enemy) < Math.max(250, weaponReach(enemy), weaponReach(ship)) + 100;
}

interface DirectionalBattery {
  readonly group: WeaponPostureGroup;
  readonly slot: number;
  readonly range: number;
}

function directionalBatteries(input: SpacingInput): DirectionalBattery[] {
  return input.ship.setup.weapons.flatMap((part, slot) => {
    const group = weaponGroup(input.ship, slot);
    if (!part.weapon || !group || group.focus === 'turret') return [];
    return [{ group, slot, range: part.weapon.rangeMeters }];
  });
}

function selectedBatteries(
  input: SpacingInput,
  batteries: DirectionalBattery[]
): DirectionalBattery[] {
  const strategy = input.ship.strategy;
  if (strategy?.focus !== 'forward' && strategy?.focus !== 'broadside') return batteries;
  const selected = batteries.filter(
    ({ group }) =>
      group.focus === strategy.focus &&
      (group.focus !== 'broadside' ||
        !strategy.broadsideFacing ||
        group.facing === strategy.broadsideFacing)
  );
  return selected.length ? selected : batteries;
}

/** Directional readiness matters even while guns reload. Angular alignment
 * gives a graded approach to the real arc rather than rewarding a blind turn. */
function alignmentValue(
  ours: MutableCombatant,
  theirs: MutableCombatant,
  batteries: DirectionalBattery[]
): number {
  const range = separation(ours, theirs);
  return Math.max(
    0,
    ...batteries.map(({ group, slot, range: reach }) => {
      if (range > reach * 1.15) return 0;
      const gun = ours.setup.weapons[slot]?.weapon;
      if (!gun) return 0;
      const heading = aimedHeading(ours, theirs, group);
      const alignment = (1 + Math.cos(ours.headingRadians - heading)) / 2;
      return weaponInArc(ours, theirs.position, slot, gun) ? 1 : alignment * 0.75;
    })
  );
}

/** Generate tactical directions, not a second flight controller. Every command
 * is forecast and executed by the existing navigation runtime. */
function spacingCommands(input: SpacingInput, batteries: DirectionalBattery[]): FlightCommand[] {
  const { ship, enemy, speedFactor } = input;
  const speed = Math.max(65, ship.setup.combatSpeed ?? 120) * speedFactor;
  const toward = normalize(enemy.position.x - ship.position.x, enemy.position.y - ship.position.y);
  const bearing = Math.atan2(toward.y, toward.x);
  const directions = [Math.PI, Math.PI * 0.5, -Math.PI * 0.5, Math.PI * 0.75, -Math.PI * 0.75];
  const headings = [bearing, bearing + Math.PI / 2, bearing - Math.PI / 2];
  const commands: FlightCommand[] = [];
  if (input.ramThreat && input.kind) {
    // Full main-engine thrust along either crossing lane, away from the
    // charge, or toward it for protected-bow alignment. No prescribed turn.
    for (const heading of [
      ship.headingRadians,
      bearing,
      bearing + Math.PI,
      bearing + Math.PI / 2,
      bearing - Math.PI / 2,
    ]) {
      commands.push({ kind: 'drive', heading, speed: Math.max(65, ship.setup.combatSpeed ?? 120) });
    }
    commands.push({ kind: 'turn', heading: bearing });
  }
  if (!input.kind) return commands;
  if (input.kind === 'engage') {
    const direction = input.travel ?? toward;
    const aimHeadings = [
      ...new Set(batteries.map(({ group }) => aimedHeading(ship, enemy, group))),
    ];
    for (const heading of aimHeadings) {
      commands.push({ kind: 'turn-translate', heading, direction, speed });
      commands.push({ kind: 'turn', heading });
      commands.push({ kind: 'turn-translate', heading, direction, speed: speed * 0.45 });
    }
    return commands;
  }
  for (const offset of directions) {
    const direction = { x: Math.cos(bearing + offset), y: Math.sin(bearing + offset) };
    commands.push({ kind: 'translate', direction, speed });
    // The usual forward / broadside aim is not obligatory: let the real gun
    // arcs and turn time decide which of these attitudes is worth retaining.
    for (const heading of headings) {
      commands.push({ kind: 'turn-translate', heading, direction, speed });
    }
  }
  for (const sign of [-1, 1]) {
    const side = { x: -toward.y * sign, y: toward.x * sign };
    const lane = crossingLane(ship, enemy, side, separation(ship, enemy));
    commands.push({ kind: 'drive', heading: Math.atan2(lane.y, lane.x), speed });
  }
  return commands;
}

/** Forecast the opponent from its current motion. The player's own pose is
 * supplied by the actual command-integrator, including turn and RCS limits. */
function projectedEnemy(enemy: MutableCombatant, seconds: number): MutableCombatant {
  return {
    ...enemy,
    position: predictedCombatPosition(enemy, seconds),
    headingRadians: enemy.headingRadians + (enemy.turnRateRadiansPerSecond ?? 0) * seconds,
  };
}

/** All candidates in one preference use the same detached opponent samples. */
function cachedEnemyForecast(enemy: MutableCombatant) {
  const poses = new Map<number, MutableCombatant>();
  return (seconds: number): MutableCombatant => {
    let pose = poses.get(seconds);
    if (!pose) {
      pose = projectedEnemy(enemy, seconds);
      poses.set(seconds, pose);
    }
    return pose;
  };
}

function spacingScore(
  input: SpacingInput,
  samples: readonly FlightForecastSample[],
  batteries: DirectionalBattery[],
  enemyAt: (seconds: number) => MutableCombatant
): number {
  const { ship, enemy, arena, desiredRange, kind } = input;
  const initialRange = separation(ship, enemy);
  const ownClock = { readyAt: [...ship.cooldowns], startsAt: 0 };
  const enemyClock = { readyAt: [...enemy.cooldowns], startsAt: 0 };
  let ownDamage = 0;
  let receivedDamage = 0;
  let range = initialRange;
  let unsafe = 0;
  let alignment = 0;
  let mineWindow = 0;
  let impactRisk = 0;
  const minimum = 155;
  for (const sample of samples) {
    const ours = { ...ship, ...sample };
    const theirs = enemyAt(sample.seconds);
    if (input.ramThreat) impactRisk = Math.max(impactRisk, ramRisk(ours, theirs));
    if (!kind) continue;
    const interval = sample.seconds - ownClock.startsAt;
    ownDamage += hostileArcDamage(ours, theirs, arena, interval, ownClock);
    receivedDamage += hostileArcDamage(theirs, ours, arena, interval, enemyClock);
    ownClock.startsAt = enemyClock.startsAt = sample.seconds;
    range = separation(ours, theirs);
    unsafe = Math.max(unsafe, minimum - range);
    if (kind !== 'escape') alignment += alignmentValue(ours, theirs, batteries);
    if (
      kind === 'minefield' &&
      ship.mineCooldown <= sample.seconds &&
      usefulMineCorridor(ours, theirs)
    )
      mineWindow = 1;
  }
  const speed = Math.max(65, ship.setup.combatSpeed ?? 120);
  // An imminent kinetic hit can outweigh the marginal value of a gun arc.
  const ramPenalty = speed * 12 * impactRisk;
  if (!kind) return -ramPenalty;
  const damageValue =
    speed *
    (2 * Math.min(1, ownDamage / health(enemy)) - 3 * Math.min(1, receivedDamage / health(ship)));
  // A short exposure can justify a crossing, but never reward staying
  // pinned at close range. Full escape retains independent exit progress.
  const batteryReach = Math.max(0, ...batteries.map((battery) => battery.range));
  const goal = Math.max(
    minimum,
    kind === 'minefield' && batteryReach > 0
      ? Math.min(desiredRange, batteryReach * 0.85)
      : desiredRange
  );
  const rangeValue =
    kind === 'extend' || kind === 'minefield'
      ? Math.abs(initialRange - goal) - Math.abs(range - goal)
      : 0;
  const aimValue =
    (speed * (kind === 'extend' ? 0.9 : 2.4) * alignment) / Math.max(1, samples.length);
  return (
    rangeValue * 0.85 + damageValue + aimValue + mineWindow * speed * 0.35 - unsafe * 2 - ramPenalty
  );
}

export function combatSpacingPreference(input: SpacingInput): FlightManeuverPreference | undefined {
  if (!input.kind && !input.ramThreat) return undefined;
  if (input.ship === input.enemy || input.enemy.hullHp <= 0) return undefined;
  // Degraded propulsion already uses the shared emergency-flight authority.
  if (input.ship.subsystems.engine <= 0) return undefined;
  if (!input.ramThreat && input.kind === 'escape' && !escapeUnderThreat(input)) return undefined;
  const batteries = selectedBatteries(input, directionalBatteries(input));
  if (
    !input.ramThreat &&
    input.kind === 'engage' &&
    !batteries.some(
      (battery) =>
        separation(input.ship, input.enemy) <= battery.range * 1.2 &&
        hasClearCombatShot(input.ship, input.enemy, battery.slot, input.arena)
    )
  )
    return undefined;
  const ramAt = ramForecast(input);
  const enemyAt = ramAt ?? cachedEnemyForecast(input.enemy);
  return {
    commands: () => spacingCommands(input, batteries),
    routeWeight: !input.kind || input.kind === 'escape' ? 1 : input.kind === 'engage' ? 0.75 : 0.15,
    score: (samples) => spacingScore(input, samples, batteries, enemyAt),
    ...(ramAt
      ? {
          contactScore: (sample: FlightForecastSample) =>
            -ramRisk({ ...input.ship, ...sample }, ramAt(sample.seconds)),
        }
      : {}),
  };
}

export function combatNavigationOrder(
  ship: MutableCombatant,
  ram: boolean,
  kind?: SpacingKind,
  ramThreat = false
): string {
  const values = [ship.tactic, ram, ship.ramApproach?.phase ?? ''];
  if (kind) values.push(kind, ship.strategy?.focus ?? '', ship.strategy?.broadsideFacing ?? '');
  if (ramThreat) values.push('incoming-ram');
  return values.join(':');
}
