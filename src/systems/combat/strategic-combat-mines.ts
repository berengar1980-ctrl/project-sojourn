import { mineFieldContact } from './mine-field-contact';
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

import {
  applyDamage,
  combatShieldCenter,
  combatShieldGeometry,
  combatShieldHeading,
  segmentShieldHit,
} from './strategic-combat-damage';
import { orientedHullRadius, shipContactEnvelope } from '../../core/ship-contact-geometry';
import { resolveCombatContactProfile } from './combat-ship-contact-geometry';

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

/** Reuse the physical shield/hull envelope rather than detonating at sensor range. */
function mineContactEnvelope(target: MutableCombatant) {
  if (target.shieldHp > 0) {
    const geometry = combatShieldGeometry(target);
    return {
      center: combatShieldCenter(target),
      headingRadians: combatShieldHeading(target),
      radiusX: Math.max(1, geometry.radiusX),
      radiusY: Math.max(1, geometry.radiusY),
    };
  }
  const { length, geometry } = resolveCombatContactProfile(target);
  return shipContactEnvelope(target.position, target.headingRadians, length, geometry, false);
}

function advanceMineApproach(mine: MutableMine, target: MutableCombatant, dt: number): boolean {
  const range = distance(mine.position, target.position);
  if (mine.homingSpeed === undefined) {
    if (range > mine.definition.triggerRadiusMeters) return false;
    mine.homingSpeed = 0;
  }
  const envelope = mineContactEnvelope(target);
  const aim = envelope.center;
  const direction = normalize(aim.x - mine.position.x, aim.y - mine.position.y);
  const remaining = distance(mine.position, aim);
  const surface = orientedHullRadius(
    direction.x,
    direction.y,
    envelope.headingRadians,
    envelope.radiusX,
    envelope.radiusY
  );
  const gap = Math.max(0, remaining - surface);
  const step = Math.min(dt, mine.pursuitRemaining);
  const maxSpeed = mine.definition.pursuitSpeedMetersPerSecond;
  const speed = Math.min(maxSpeed, mine.homingSpeed + (maxSpeed / 0.7) * step);
  const travel = Math.min(gap, (mine.homingSpeed + speed) * 0.5 * step);
  if (remaining > 0.001) mine.homingHeading = Math.atan2(direction.y, direction.x);
  mine.position = {
    x: mine.position.x + direction.x * travel,
    y: mine.position.y + direction.y * travel,
  };
  mine.pursuitRemaining = Math.max(0, mine.pursuitRemaining - step);
  // A mine out of propellant remains a stationary contact mine, not a phantom blast.
  mine.homingSpeed = mine.pursuitRemaining > 0 ? speed : 0;
  if (mine.pursuitRemaining <= 0 && gap > travel + 0.001) delete mine.homingHeading;
  return gap <= travel + 0.001;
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
  const previous = { ...mine.position };
  const hit = mine.armedSeconds <= 0 && advanceMineApproach(mine, target, dt);
  if (mineFieldContact(runtime, mine, previous, deltaSeconds)) {
    runtime.mines.splice(index, 1);
    return;
  }
  if (!hit) return;
  const contact = mine.position;
  const heading = mine.homingHeading ?? 0;
  // Cast from just outside the contact point to retain the shield's visual anchor.
  const shieldHit = segmentShieldHit(
    { x: contact.x - Math.cos(heading) * 0.1, y: contact.y - Math.sin(heading) * 0.1 },
    combatShieldCenter(target),
    target
  );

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
      heading,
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
