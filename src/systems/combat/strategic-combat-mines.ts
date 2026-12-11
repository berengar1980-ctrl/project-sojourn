import { nativeMineDamage } from './combat-native-damage';
import { usefulEscapeMine } from './combat-commitment';
import type { ShipMineDefinition } from '../../core/combat-types';

import type {
  MutableCombatant,
  StrategicCombatRuntime,
  StrategicCombatSide,
  MutableMine,
} from './strategic-combat-types';

import { distance, MINE_DROP_COOLDOWN, normalize } from './strategic-combat-geometry';

import { runtimeEnemy, runtimeCombatant, recordRuntimeImpact } from './strategic-combat-runtime';

import { applyDamage, combatShieldCenter, projectileHullEntry, segmentShieldHit } from './strategic-combat-damage';

function chooseRuntimeMine(
  source: MutableCombatant,
  target: MutableCombatant
): ShipMineDefinition | null {
  if (source.mineStock.length === 0) return null;
  const preferredKind =
    target.shieldHp > 0
      ? 'ion'
      : distance(source.position, target.position) > 360
        ? 'hunter'
        : 'shaped_charge';
  return (
    source.mineStock.find((mine) => mine.kind === preferredKind) ?? source.mineStock[0] ?? null
  );
}

/** A minefield ship waits until its present track intersects the enemy's
 * predicted approach, so inventory creates a real route denial rather than
 * an arbitrary trail of mines.
 */
export function usefulMineCorridor(source: MutableCombatant, target: MutableCombatant): boolean {
  const dx = source.position.x - target.position.x;
  const dy = source.position.y - target.position.y;
  const distanceToShip = Math.hypot(dx, dy);
  if (distanceToShip > 720 || distanceToShip < 135) return false;
  // Mines stay at the deployment point: the target must approach that point,
  // not necessarily close the gap to the moving minelayer.
  const speed = Math.hypot(target.velocity.x, target.velocity.y);
  if (speed < 10) return distanceToShip < 400;
  const closing = target.velocity.x * dx + target.velocity.y * dy;
  if (closing <= 0) return false;
  const approach = Math.max(
    0,
    Math.min(3, (dx * target.velocity.x + dy * target.velocity.y) / (speed * speed))
  );
  const closestX = target.position.x + target.velocity.x * approach;
  const closestY = target.position.y + target.velocity.y * approach;
  return Math.hypot(closestX - source.position.x, closestY - source.position.y) < 240;
}

function canDeployMine(
  runtime: StrategicCombatRuntime,
  side: StrategicCombatSide,
  source: MutableCombatant,
  justified: boolean
): boolean {
  if (!justified || source.mineStock.length === 0 || source.mineCooldown > 0) return false;
  return !runtime.mines.some(
    (mine) =>
      mine.owner === side &&
      distance(mine.position, source.position) < mine.definition.triggerRadiusMeters * 1.6
  );
}

export function maybeDropRuntimeMine(
  runtime: StrategicCombatRuntime,
  side: StrategicCombatSide,
  source: MutableCombatant,
  target: MutableCombatant,
  deltaSeconds: number
): void {
  source.mineCooldown = Math.max(0, source.mineCooldown - deltaSeconds);
  const range = distance(source.position, target.position);
  const defensiveMine =
    source.tactic === 'flee' &&
    range <= 640 &&
    target.subsystems.engine > 0 &&
    usefulEscapeMine(source, target, runtime.arena);
  // Armed AI ships can also deploy an opportunistic mine during a close pass.
  const tacticalMine =
    source.tactic !== 'flee' &&
    source.tactic !== 'minefield' &&
    range >= 155 &&
    range <= 470 &&
    (target.velocity.x - source.velocity.x) * (target.position.x - source.position.x) +
      (target.velocity.y - source.velocity.y) * (target.position.y - source.position.y) <
      0;
  const zoneMine = source.tactic === 'minefield' && usefulMineCorridor(source, target);
  if (!canDeployMine(runtime, side, source, Boolean(zoneMine || defensiveMine || tacticalMine)))
    return;
  if (range > 720) return;
  const definition = defensiveMine
    ? (source.mineStock.find((mine) => mine.kind === 'hunter') ?? chooseRuntimeMine(source, target))
    : chooseRuntimeMine(source, target);
  if (!definition) return;
  const stockIndex = source.mineStock.findIndex((mine) => mine.id === definition.id);
  if (stockIndex >= 0) source.mineStock.splice(stockIndex, 1);

  runtime.mineSerial += 1;
  source.mineCooldown = MINE_DROP_COOLDOWN;
  runtime.mines.push({
    id: runtime.mineSerial,
    owner: side,
    position: { ...source.position },
    armedSeconds: 0.7,
    pursuitRemaining: definition.pursuitSeconds,
    definition,
  });
  runtime.lastEvent = source.setup.name + ': ' + definition.name + ' gelegt';
  runtime.combatLog?.push({
    timeSeconds: Number(runtime.elapsedSeconds.toFixed(2)),
    side,
    event: 'action',
    detail:
      'MINE_DEPLOY ' +
      definition.id +
      (zoneMine ? ' ZONE_DENIAL' : defensiveMine ? ' REAR_GUARD' : ' CLOSE_PASS'),
  });
}

function advanceRuntimeMine(
  runtime: StrategicCombatRuntime,
  mine: MutableMine,
  index: number,
  deltaSeconds: number
): void {
  const dt = Math.max(0, deltaSeconds - mine.armedSeconds);
  mine.armedSeconds = Math.max(0, mine.armedSeconds - deltaSeconds);
  const target = runtimeEnemy(runtime, mine.owner);
  if (target.hullHp <= 0) {
    runtime.mines.splice(index, 1);
    return;
  }
  if (mine.armedSeconds > 0) return;
  const range = distance(mine.position, target.position);
  if (mine.homingSpeed === undefined) {
    if (range > mine.definition.triggerRadiusMeters) return;
    if (mine.pursuitRemaining <= 0) return;
    mine.homingSpeed = 0;
  }
  const aim = target.shieldHp > 0 ? combatShieldCenter(target) : target.position;
  const direction = normalize(aim.x - mine.position.x, aim.y - mine.position.y);
  mine.homingHeading = Math.atan2(direction.y, direction.x);
  const step = Math.min(dt, mine.pursuitRemaining);
  const maxSpeed = mine.definition.pursuitSpeedMetersPerSecond;
  const speed = Math.min(maxSpeed, mine.homingSpeed + (maxSpeed / 0.7) * step);
  const travel = Math.min(distance(mine.position, aim), (mine.homingSpeed + speed) * 0.5 * step);
  const from = { ...mine.position };
  const next = { x: from.x + direction.x * travel, y: from.y + direction.y * travel };
  const shieldHit = segmentShieldHit(from, next, target);
  // A mine already inside a shield (e.g. a ship swept over it) also contacts.
  const insideShield =
    target.shieldHp > 0 && !segmentShieldHit(from, aim, target);
  const hullEntry = target.shieldHp <= 0 ? projectileHullEntry(from, next, target) : null;
  const contact = shieldHit?.point ??
    (insideShield ? from : hullEntry === null ? null : {
      x: from.x + (next.x - from.x) * hullEntry,
      y: from.y + (next.y - from.y) * hullEntry,
    });
  if (!contact) {
    mine.position = next;
    mine.homingSpeed = speed;
    mine.pursuitRemaining = Math.max(0, mine.pursuitRemaining - step);
    if (mine.pursuitRemaining <= 0) {
      // A missed pass ends the chase; the spent mine does not magically explode.
      runtime.mines.splice(index, 1);
    }
    return;
  }
  mine.position = { ...contact };

  runtime.impactSerial += 1;
  const source = runtimeCombatant(runtime, mine.owner);
  const damage = nativeMineDamage(mine.definition);
  const result = applyDamage(
    target,
    damage.shieldDamage,
    damage.hullDamage,
    source,
    false,
    mine.position,
    'missile',
    runtime.impactSerial,
    shieldHit ?? undefined,
    'hull',
    contact
  );
  recordRuntimeImpact(runtime, {
    serial: runtime.impactSerial,
    target: mine.owner === 'attacker' ? 'defender' : 'attacker',
    layer: result.layer,
    damage: result.damage,
    position: { ...mine.position },
    mineBlast: {
      kind: mine.definition.kind,
      radiusMeters: mine.definition.blastRadiusMeters,
      heading: mine.homingHeading ?? 0,
    },
  });
  runtime.lastEvent =
    source.setup.name +
    ': ' +
    mine.definition.name +
    ' detoniert · ' +
    (result.layer === 'shield' ? 'Schild' : 'Hülle') +
    ' -' +
    Math.round(result.damage);
  runtime.combatLog?.push({
    timeSeconds: Number(runtime.elapsedSeconds.toFixed(2)),
    side: mine.owner,
    event: 'action',
    detail:
      'MINE_DETONATE ' + mine.definition.id + ' ' + result.layer + ' ' + Math.round(result.damage),
  });
  runtime.mines.splice(index, 1);
}

export function advanceRuntimeMines(runtime: StrategicCombatRuntime, deltaSeconds: number): void {
  for (let index = runtime.mines.length - 1; index >= 0; index -= 1) {
    advanceRuntimeMine(runtime, runtime.mines[index]!, index, deltaSeconds);
  }
}
