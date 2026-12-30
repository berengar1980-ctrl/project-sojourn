import { mineFieldContact } from './mine-field-contact';
import { addHullScar } from './combat-hull-scars';
import { nativeMineDamage } from './combat-native-damage';
import { applyDamage, directionalHullDamage } from './strategic-combat-damage';
import {
  relativePathDistance,
  safeThrowAim,
  throwSelectionCost,
  shipRadius,
  THROW_CLEARANCE,
  THROW_SPEED,
  type ThrowPoint,
} from './combat-tractor-throw-aim';
import { distance, normalize } from './strategic-combat-geometry';
import { recordRuntimeImpact } from './strategic-combat-runtime';
import type {
  MutableCombatant,
  CombatVisualAsteroid,
  StrategicCombatObstacle,
  MutableThrownAsteroid,
  StrategicCombatRuntime,
  StrategicCombatSide,
} from './strategic-combat-types';

const MAX_RADIUS = 35;
const COOLDOWN_SECONDS = 6;
const CAPTURE_SECONDS = 0.65;
const CHARGE_SECONDS = 0.85;
const MAX_BLOCKED_SECONDS = 2;
// Physical asteroid and wreck throws now deal one third of their original damage.
// Thrown mines still use the unmodified mine definitions.
const THROWN_OBJECT_SHIELD_DAMAGE = 130 / 3;
const THROWN_OBJECT_HULL_DAMAGE = 95 / 3;

function selectThrowable(
  runtime: StrategicCombatRuntime,
  side: StrategicCombatSide,
  ship: MutableCombatant,
  reach: number,
  target: MutableCombatant
): {
  rock: CombatVisualAsteroid | undefined;
  mine: StrategicCombatRuntime['mines'][number] | undefined;
} {
  const rock = (runtime.arena.asteroids ?? [])
    .filter(
      (candidate) =>
        candidate.kind === 'debris' &&
        !candidate.throwProtected &&
        !candidate.routeBlocking &&
        !candidate.containerVariant &&
        !candidate.sectionVariant &&
        !candidate.combatWreckVariant &&
        !candidate.destroyedShipId &&
        candidate.radius >= 5 &&
        candidate.radius <= MAX_RADIUS
    )
    .filter((candidate) => distance(ship.position, candidate.position) <= reach)
    .filter(
      (candidate) => !runtime.thrownAsteroids.some((thrown) => thrown.asteroidId === candidate.id)
    )
    .filter((candidate) =>
      safeThrowAim(
        runtime,
        ship,
        target,
        candidate.position,
        candidate.collisionRadius ?? candidate.radius,
        candidate.id
      )
    )
    .sort(
      (a, b) =>
        throwSelectionCost(ship, target, a.position, a.collisionRadius ?? a.radius) -
        throwSelectionCost(ship, target, b.position, b.collisionRadius ?? b.radius)
    )[0];
  // Reuse the same five-phase throw for an existing, armed OWN mine.
  // Never capture an opposing mine or fabricate ammunition.
  const mine = !rock
    ? runtime.mines?.find(
        (candidate) =>
          candidate.owner === side &&
          candidate.armedSeconds <= 0 &&
          distance(ship.position, candidate.position) <= reach &&
          safeThrowAim(runtime, ship, target, candidate.position, 9, 'mine-' + candidate.id)
      )
    : undefined;
  return { rock, mine };
}

function removeCapturedThrowable(
  runtime: StrategicCombatRuntime,
  rock?: CombatVisualAsteroid,
  mine?: StrategicCombatRuntime['mines'][number]
): void {
  if (rock) {
    const asteroids = runtime.arena.asteroids as CombatVisualAsteroid[] | undefined;
    const obstacles = runtime.arena.obstacles as StrategicCombatObstacle[] | undefined;
    const rockIndex = asteroids?.indexOf(rock) ?? -1;
    if (rockIndex >= 0) asteroids?.splice(rockIndex, 1);
    const obstacleIndex = obstacles?.findIndex((candidate) => candidate.id === rock.id) ?? -1;
    if (obstacleIndex >= 0) obstacles?.splice(obstacleIndex, 1);
  } else if (mine) {
    runtime.mines.splice(runtime.mines.indexOf(mine), 1);
  }
}

function thrownRockVisuals(rock?: CombatVisualAsteroid) {
  return {
    ...(rock?.debrisVariant ? { debrisVariant: rock.debrisVariant } : {}),
    ...(rock?.sectionVariant ? { sectionVariant: rock.sectionVariant } : {}),
    ...(rock?.containerVariant ? { containerVariant: rock.containerVariant } : {}),
    ...(rock?.rotation3d ? { rotation3d: { ...rock.rotation3d } } : {}),
    ...(rock?.effectSeed !== undefined ? { effectSeed: rock.effectSeed } : {}),
  };
}

function queueTractorThrow(
  runtime: StrategicCombatRuntime,
  side: StrategicCombatSide,
  ship: MutableCombatant,
  position: { x: number; y: number },
  aim: { x: number; y: number },
  rock?: CombatVisualAsteroid,
  mine?: StrategicCombatRuntime['mines'][number]
): void {
  runtime.thrownAsteroids.push({
    owner: side,
    asteroidId: rock?.id ?? 'mine-' + mine!.id,
    ...thrownRockVisuals(rock),
    ...(rock ? { asteroidKind: rock.kind, initialRotation: rock.rotation ?? 0 } : {}),
    ...(mine ? { mineDefinition: mine.definition, heldMine: mine } : {}),
    ...(rock ? { heldRock: rock } : {}),
    position: { ...position },
    radius: rock?.radius ?? 9,
    collisionRadius: rock?.collisionRadius ?? rock?.radius ?? 9,
    velocity: { x: aim.x * THROW_SPEED, y: aim.y * THROW_SPEED },
    ageSeconds: 0,
    phase: 'capture',
    origin: { ...ship.position },
  });
}

function canLaunchThrow(ship: MutableCombatant, target: MutableCombatant): boolean {
  return (
    Boolean(ship.setup.tractorCanManipulateObjects) &&
    ship.shieldHp <= 0 &&
    ship.subsystems.tractor > 0 &&
    ship.tactic !== 'flee' &&
    (ship.tractorThrowCooldown ?? 0) <= 0 &&
    target.hullHp > 0
  );
}

export function maybeLaunchTractorAsteroid(
  runtime: StrategicCombatRuntime,
  side: StrategicCombatSide,
  ship: MutableCombatant,
  target: MutableCombatant
): void {
  if (!canLaunchThrow(ship, target)) return;
  const reach = Math.min(700, ship.setup.tractorRangeMeters ?? 0);
  if (reach <= 0 || distance(ship.position, target.position) > 1200) return;
  const { rock, mine } = selectThrowable(runtime, side, ship, reach, target);
  if (!rock && !mine) return;
  const position = rock?.position ?? mine!.position;
  const aim = safeThrowAim(
    runtime,
    ship,
    target,
    position,
    rock?.collisionRadius ?? rock?.radius ?? 9,
    rock?.id ?? 'mine-' + mine!.id
  );
  if (!aim) return;
  // Remove the captured rock from normal asteroid physics; it now has one
  // authoritative projectile position instead of a duplicate stationary body.
  removeCapturedThrowable(runtime, rock, mine);
  queueTractorThrow(runtime, side, ship, position, aim, rock, mine);
  target.tractorThreatenedUntil = runtime.elapsedSeconds + 12;
  ship.tractorThrowCooldown = COOLDOWN_SECONDS;
  recordTractorLaunch(runtime, side, ship, rock, mine);
}

function recordTractorLaunch(
  runtime: StrategicCombatRuntime,
  side: StrategicCombatSide,
  ship: MutableCombatant,
  rock?: CombatVisualAsteroid,
  mine?: StrategicCombatRuntime['mines'][number]
): void {
  runtime.lastEvent =
    ship.setup.name +
    (mine
      ? ': TRAKTOR ERFASST MINE'
      : rock?.debrisVariant || rock?.sectionVariant || rock?.containerVariant
        ? ': TRAKTOR ERFASST SCHROTT'
        : ': TRAKTOR ERFASST ASTEROID');
  runtime.combatLog.push({
    timeSeconds: Number(runtime.elapsedSeconds.toFixed(2)),
    side,
    event: 'action',
    detail:
      (mine
        ? 'TRACTOR_MINE_THROW '
        : rock?.debrisVariant || rock?.sectionVariant || rock?.containerVariant
          ? 'TRACTOR_SCRAP_THROW '
          : 'TRACTOR_ASTEROID_THROW ') + (rock?.id ?? mine!.id),
  });
}

function hitThrownAsteroid(
  runtime: StrategicCombatRuntime,
  rock: MutableThrownAsteroid,
  previous: ThrowPoint
): boolean {
  const enemy = rock.owner === 'attacker' ? runtime.defender : runtime.attacker;
  if (enemy.hullHp <= 0) return false;
  const hitRadius =
    (rock.collisionRadius ?? rock.radius) +
    Math.max(enemy.setup.shieldGeometry?.radiusX ?? 30, enemy.setup.shieldGeometry?.radiusY ?? 20);
  if (relativePathDistance(previous, rock.position, enemy.position, { x: 0, y: 0 }, 0) > hitRadius)
    return false;
  if (rock.mineDefinition) {
    const source = rock.owner === 'attacker' ? runtime.attacker : runtime.defender;
    runtime.impactSerial += 1;
    const result = applyDamage(
      enemy,
      nativeMineDamage(rock.mineDefinition).shieldDamage,
      nativeMineDamage(rock.mineDefinition).hullDamage,
      source,
      false,
      rock.position,
      'missile',
      runtime.impactSerial
    );
    recordRuntimeImpact(runtime, {
      serial: runtime.impactSerial,
      target: rock.owner === 'attacker' ? 'defender' : 'attacker',
      layer: result.layer,
      damage: result.damage,
      position: { ...rock.position },
      weaponKind: 'missile',
      mineBlast: {
        kind: rock.mineDefinition.kind,
        radiusMeters: rock.mineDefinition.blastRadiusMeters,
        heading: Math.atan2(enemy.position.y - rock.position.y, enemy.position.x - rock.position.x),
      },
    });
    runtime.lastEvent = 'TRAKTORMINE DETONIERT · ' + Math.round(result.damage) + ' HP';
    runtime.combatLog.push({
      timeSeconds: Number(runtime.elapsedSeconds.toFixed(2)),
      side: rock.owner,
      event: 'action',
      detail:
        'MINE_DETONATE ' +
        rock.mineDefinition.id +
        ' ' +
        result.layer +
        ' ' +
        Math.round(result.damage),
    });
    return true;
  }
  const shieldDamage = Math.min(enemy.shieldHp, THROWN_OBJECT_SHIELD_DAMAGE);
  enemy.shieldHp -= shieldDamage;
  const hullDamage = directionalHullDamage(
    enemy,
    enemy.shieldHp <= 0 ? THROWN_OBJECT_HULL_DAMAGE : 0,
    rock.position
  );
  const before = enemy.hullHp;
  enemy.hullHp = Math.max(0, before - hullDamage);
  addHullScar(enemy, rock.position, before - enemy.hullHp);
  runtime.impactSerial += 1;
  recordRuntimeImpact(runtime, {
    serial: runtime.impactSerial,
    target: rock.owner === 'attacker' ? 'defender' : 'attacker',
    layer: hullDamage > 0 ? 'hull' : 'shield',
    damage: shieldDamage + hullDamage,
    position: { ...rock.position },
    weaponKind: 'missile',
    source: 'tractor_asteroid',
  });
  const isScrap = Boolean(rock.debrisVariant || rock.sectionVariant || rock.containerVariant);
  runtime.lastEvent =
    (isScrap ? 'SCHROTTTREFFER · ' : 'ASTEROIDENTREFFER · ') +
    Math.round(shieldDamage + hullDamage) +
    ' HP';
  runtime.combatLog.push({
    timeSeconds: Number(runtime.elapsedSeconds.toFixed(2)),
    side: rock.owner,
    event: 'impact',
    detail:
      (isScrap ? 'TRACTOR_SCRAP_HIT' : 'TRACTOR_ASTEROID_HIT') +
      ' shield=' +
      shieldDamage +
      ' hull=' +
      hullDamage,
  });
  return true;
}

/** Keep the held object outside the live ship envelope, not at a stale anchor. */
function moveHeldRock(rock: MutableThrownAsteroid, ship: MutableCombatant, dt: number): void {
  // Preserve the held offset as the tractor source translates.
  rock.position.x += ship.position.x - rock.origin.x;
  rock.position.y += ship.position.y - rock.origin.y;
  rock.origin = { ...ship.position };
  const dx = rock.position.x - ship.position.x;
  const dy = rock.position.y - ship.position.y;
  const length = Math.hypot(dx, dy);
  const minimum = shipRadius(ship) + (rock.collisionRadius ?? rock.radius) + THROW_CLEARANCE;
  const direction =
    length > 0.001
      ? normalize(dx, dy)
      : { x: Math.cos(ship.headingRadians ?? 0), y: Math.sin(ship.headingRadians ?? 0) };
  const preferred = Math.max(110, minimum);
  const offset = Math.max(minimum, length - Math.min(Math.max(0, length - preferred), 150 * dt));
  rock.position.x = ship.position.x + direction.x * offset;
  rock.position.y = ship.position.y + direction.y * offset;
}

export function releaseHeldRock(
  runtime: StrategicCombatRuntime,
  rock: MutableThrownAsteroid
): void {
  if (rock.heldMine) {
    runtime.mines.push({ ...rock.heldMine, position: { ...rock.position } });
  } else if (rock.heldRock) {
    const original = rock.heldRock;
    const asteroids = runtime.arena.asteroids as CombatVisualAsteroid[] | undefined;
    const obstacles = runtime.arena.obstacles as StrategicCombatObstacle[] | undefined;
    const velocity = { x: 0, y: 0 };
    const restored = {
      ...original,
      position: { ...rock.position },
      velocity,
      ...(original.physics ? { physics: { ...original.physics, velocity } } : {}),
    };
    runtime.arena.fieldWorld?.removedIds.delete(original.id);
    if (!asteroids?.some((body) => body.id === original.id)) asteroids?.push(restored);
    const shared = runtime.arena.fieldWorld?.asteroids;
    if (shared && shared !== asteroids && !shared.some((body) => body.id === original.id)) {
      shared.push(restored);
    }
    if (original.routeBlocking && !obstacles?.some((body) => body.id === original.id)) {
      obstacles?.push({
        id: original.id,
        position: restored.position,
        radius: original.collisionRadius ?? original.radius,
      });
    }
  }
}

function advanceHeldRock(
  runtime: StrategicCombatRuntime,
  rock: MutableThrownAsteroid,
  dt: number
): boolean {
  const ship = runtime[rock.owner];
  const target = rock.owner === 'attacker' ? runtime.defender : runtime.attacker;
  rock.ageSeconds += dt;
  moveHeldRock(rock, ship, dt);
  if (ship.hullHp <= 0 || ship.subsystems.tractor <= 0 || ship.powerFault === 'total') {
    runtime.lastEvent =
      ship.setup.name +
      ' · Traktorverbindung verloren · ' +
      (ship.hullHp <= 0
        ? 'Schiff zerstört'
        : ship.subsystems.tractor <= 0
          ? 'Emitter ausgefallen'
          : 'Stromausfall');
    releaseHeldRock(runtime, rock);
    return true;
  }
  if (rock.ageSeconds < CAPTURE_SECONDS) return false;
  rock.phase = 'charge';
  if (rock.ageSeconds < CAPTURE_SECONDS + CHARGE_SECONDS) return false;
  const aim = safeThrowAim(
    runtime,
    ship,
    target,
    rock.position,
    rock.collisionRadius ?? rock.radius,
    rock.asteroidId
  );
  if (aim && target.hullHp > 0 && ship.shieldHp <= 0) {
    rock.velocity = { x: aim.x * THROW_SPEED, y: aim.y * THROW_SPEED };
    rock.phase = 'flight';
    rock.ageSeconds = 0;
    delete rock.heldRock;
    delete rock.heldMine;
    return false;
  }
  if (rock.ageSeconds < CAPTURE_SECONDS + CHARGE_SECONDS + MAX_BLOCKED_SECONDS) return false;
  runtime.lastEvent = ship.setup.name + ' · Wurf abgebrochen · Kein sicherer Wurfkorridor';
  releaseHeldRock(runtime, rock);
  return true;
}

function advanceFlyingRock(
  runtime: StrategicCombatRuntime,
  rock: MutableThrownAsteroid,
  dt: number
): boolean {
  const previous = { ...rock.position };
  rock.ageSeconds += dt;
  rock.position.x += rock.velocity.x * dt;
  rock.position.y += rock.velocity.y * dt;
  if (
    rock.mineDefinition &&
    mineFieldContact(
      runtime,
      {
        owner: rock.owner,
        position: rock.position,
        definition: rock.mineDefinition,
        armedSeconds: 0,
      },
      previous,
      dt
    )
  )
    return true;
  const owner = runtime[rock.owner];
  if (
    relativePathDistance(previous, rock.position, owner.position, { x: 0, y: 0 }, 0) <
    shipRadius(owner) + (rock.collisionRadius ?? rock.radius)
  )
    return true;
  const blocked = [...(runtime.arena.obstacles ?? []), ...(runtime.arena.asteroids ?? [])].some(
    (body) =>
      body.id !== rock.asteroidId &&
      relativePathDistance(previous, rock.position, body.position, { x: 0, y: 0 }, 0) <=
        body.radius + (rock.collisionRadius ?? rock.radius)
  );
  return blocked || hitThrownAsteroid(runtime, rock, previous) || rock.ageSeconds > 8;
}

export function advanceThrownAsteroids(
  runtime: StrategicCombatRuntime,
  dt: number,
  owner: StrategicCombatSide | 'both' = 'both'
): void {
  for (const side of ['attacker', 'defender'] as const) {
    if (owner !== 'both' && owner !== side) continue;
    const ship = runtime[side];
    ship.tractorThrowCooldown = Math.max(0, (ship.tractorThrowCooldown ?? 0) - dt);
  }
  advanceThrownBodies(runtime, dt, owner);
}
export function advanceThrownBodies(
  runtime: StrategicCombatRuntime,
  dt: number,
  owner: StrategicCombatSide | 'both' = 'both'
) {
  for (let index = runtime.thrownAsteroids.length - 1; index >= 0; index -= 1) {
    const rock = runtime.thrownAsteroids[index]!;
    if (owner !== 'both' && rock.owner !== owner) continue;
    const finished =
      rock.phase === 'flight'
        ? advanceFlyingRock(runtime, rock, dt)
        : advanceHeldRock(runtime, rock, dt);
    if (finished) runtime.thrownAsteroids.splice(index, 1);
  }
}
