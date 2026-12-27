import type { FlightCommand } from '../../core/inertial-navigation-types';
import type {
  FlightForecastSample,
  FlightManeuverPreference,
} from '../navigation/inertial-maneuver-planner';
import type { MutableCombatant, StrategicCombatArenaOptions } from './strategic-combat-types';
import { hostileArcDamage } from './combat-maneuver-utility';
import { crossingLane, predictedCombatPosition } from './combat-tactical-maneuvers';
import { normalize } from './strategic-combat-geometry';

export type SpacingKind = 'extend' | 'escape';

export function spacingKindForIntent(kind: string, clear: boolean): SpacingKind | undefined {
  return clear && (kind === 'extend' || kind === 'escape') ? kind : undefined;
}

interface SpacingInput {
  readonly ship: MutableCombatant;
  readonly enemy: MutableCombatant;
  readonly arena: StrategicCombatArenaOptions;
  readonly desiredRange: number;
  readonly kind: SpacingKind;
  readonly speedFactor: number;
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

/** Generate tactical directions, not a second flight controller. Every command
 * is forecast and executed by the existing navigation runtime. */
function spacingCommands(input: SpacingInput): FlightCommand[] {
  const { ship, enemy, speedFactor } = input;
  const speed = Math.max(65, ship.setup.combatSpeed ?? 120) * speedFactor;
  const toward = normalize(enemy.position.x - ship.position.x, enemy.position.y - ship.position.y);
  const bearing = Math.atan2(toward.y, toward.x);
  const directions = [Math.PI, Math.PI * 0.5, -Math.PI * 0.5, Math.PI * 0.75, -Math.PI * 0.75];
  const headings = [bearing, bearing + Math.PI / 2, bearing - Math.PI / 2];
  const commands: FlightCommand[] = [];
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

function spacingScore(input: SpacingInput, samples: readonly FlightForecastSample[]): number {
  const { ship, enemy, arena, desiredRange, kind } = input;
  const initialRange = separation(ship, enemy);
  const ownClock = { readyAt: [...ship.cooldowns], startsAt: 0 };
  const enemyClock = { readyAt: [...enemy.cooldowns], startsAt: 0 };
  let ownDamage = 0;
  let receivedDamage = 0;
  let range = initialRange;
  let unsafe = 0;
  const minimum = 155;
  for (const sample of samples) {
    const ours = { ...ship, ...sample };
    const theirs = projectedEnemy(enemy, sample.seconds);
    const interval = sample.seconds - ownClock.startsAt;
    ownDamage += hostileArcDamage(ours, theirs, arena, interval, ownClock);
    receivedDamage += hostileArcDamage(theirs, ours, arena, interval, enemyClock);
    ownClock.startsAt = enemyClock.startsAt = sample.seconds;
    range = separation(ours, theirs);
    unsafe = Math.max(unsafe, minimum - range);
  }
  const speed = Math.max(65, ship.setup.combatSpeed ?? 120);
  const damageValue =
    speed *
    (2 * Math.min(1, ownDamage / health(enemy)) - 3 * Math.min(1, receivedDamage / health(ship)));
  // A short exposure can justify a crossing, but never reward staying
  // pinned at close range. Full escape retains independent exit progress.
  const goal = Math.max(minimum, desiredRange);
  const rangeValue = kind === 'extend' ? Math.abs(initialRange - goal) - Math.abs(range - goal) : 0;
  return rangeValue * 0.85 + damageValue - unsafe * 2;
}

export function combatSpacingPreference(input: SpacingInput): FlightManeuverPreference | undefined {
  if (input.ship === input.enemy || input.enemy.hullHp <= 0) return undefined;
  // Degraded propulsion already uses the shared emergency-flight authority.
  if (input.ship.subsystems.engine <= 0) return undefined;
  if (input.kind === 'escape' && !escapeUnderThreat(input)) return undefined;
  return {
    commands: () => spacingCommands(input),
    routeWeight: input.kind === 'escape' ? 1 : 0.15,
    score: (samples) => spacingScore(input, samples),
  };
}
