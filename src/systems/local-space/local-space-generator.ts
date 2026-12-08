import { COMBAT_MAP_WIDTH, COMBAT_MAP_HEIGHT } from '../../core/combat-map-dimensions';
import { seededLocalGate } from '../../core/local-space-exit';
import { asteroidContactBound } from '../../core/asteroid-contact-profile';
import { ASTEROID_VISUAL_BOUND } from '../../core/asteroid-pair-outline';
import type { WorldPoint } from '../../core/world-types';
import type {
  AsteroidPhysics,
  LocalAsteroid,
  LocalSpaceInstance,
} from '../../core/local-space-types';
import { miningResources, pickMiningResource } from '../../data/resources/mining-resources';
import type { AsteroidResourceDeposit } from '../../core/local-space-types';

function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function createPhysics(
  radius: number,
  random: () => number,
  maximumDrift: number,
  maximumAngularVelocity: number,
  density: number
): AsteroidPhysics {
  const mass = Math.max(1, Math.PI * radius * radius * density);
  const speed = random() * maximumDrift;
  const direction = random() * Math.PI * 2;
  const centerOffsetRadius = radius * random() * 0.12;
  const centerOffsetAngle = random() * Math.PI * 2;

  return {
    mass,
    centerOfMassOffset: {
      x: Math.cos(centerOffsetAngle) * centerOffsetRadius,
      y: Math.sin(centerOffsetAngle) * centerOffsetRadius,
    },
    velocity: {
      x: Math.cos(direction) * speed,
      y: Math.sin(direction) * speed,
    },
    angularVelocity: (random() * 2 - 1) * maximumAngularVelocity,
    momentOfInertia: Math.max(1, 0.5 * mass * radius * radius),
  };
}

function createDeposits(
  random: () => number,
  resourceIds?: readonly string[]
): AsteroidResourceDeposit[] {
  if (random() >= 0.68) return [];

  const roll = random();
  const allowed = resourceIds ? new Set(resourceIds) : null;
  const permitted = allowed
    ? miningResources.filter((resource) => allowed.has(resource.id))
    : miningResources;
  const pool = permitted.length > 0 ? permitted : miningResources;
  const depositCount = Math.min(pool.length, roll < 0.62 ? 1 : roll < 0.9 ? 2 : 3);
  const deposits: AsteroidResourceDeposit[] = [];
  const unusedIds = pool.map((resource) => resource.id);

  for (let index = 0; index < depositCount; index++) {
    // Sample without replacement: a one-resource field cannot provide
    // three distinct deposits, and retrying duplicates could loop forever.
    const resource = pickMiningResource(random, unusedIds);
    unusedIds.splice(unusedIds.indexOf(resource.id), 1);

    const rarityAmountFactor = Math.max(0.35, 1.15 - resource.rarity * 0.055);
    const oreCapacity = Math.round((55 + random() * 155) * rarityAmountFactor);
    deposits.push({
      resourceId: resource.id,
      oreType: resource.name,
      oreRemaining: oreCapacity,
      oreCapacity,
      identified: false,
    });
  }

  return deposits;
}

function createResourceAsteroids(
  seed: number,
  random: () => number,
  width: number,
  height: number,
  resourceIds?: readonly string[],
  density: 'sparse' | 'standard' = 'standard'
): LocalAsteroid[] {
  const count =
    density === 'sparse' ? 15 + Math.floor(random() * 6) : 64 + Math.floor(random() * 17);
  const asteroids: LocalAsteroid[] = [];

  for (let index = 0; index < count; index += 1) {
    const radius = 22 + random() * 42;
    const sideBias = index % 2 === 0 ? 0.22 : 0.78;
    const x = width * (sideBias + (random() - 0.5) * 0.42);
    const y = height * (0.12 + random() * 0.76);
    const deposits = createDeposits(random, resourceIds);

    const id = `asteroid-${seed}-${index}`;
    const collisionRadius = radius * asteroidContactBound(id, 'resource');
    asteroids.push({
      id,
      kind: 'resource',
      routeBlocking: true,
      position: { x, y },
      radius,
      collisionRadius,
      contactGeometry: 'silhouette',
      rotation: random() * Math.PI * 2,
      physics: createPhysics(radius, random, 5.8, 0.1, 1.9),
      deposits,
      scanLevel: 'unscanned',
    });
  }

  return asteroids;
}

function createDebris(
  seed: number,
  random: () => number,
  width: number,
  height: number,
  density: 'sparse' | 'standard' = 'standard'
): LocalAsteroid[] {
  const count =
    density === 'sparse' ? 26 + Math.floor(random() * 8) : 127 + Math.floor(random() * 34);
  const debris: LocalAsteroid[] = [];

  for (let index = 0; index < count; index += 1) {
    const radius = 4 + random() * 9;
    const id = `debris-${seed}-${index}`;
    const collisionRadius = radius * asteroidContactBound(id, 'debris');
    debris.push({
      id,
      kind: 'debris',
      routeBlocking: false,
      position: {
        x: radius + random() * (width - radius * 2),
        y: radius + random() * (height - radius * 2),
      },
      radius,
      collisionRadius,
      contactGeometry: 'silhouette',
      rotation: random() * Math.PI * 2,
      physics: createPhysics(radius, random, 16.5, 0.36, 1.15),
      deposits: [],
      scanLevel: 'analyzed',
    });
  }

  return debris;
}

const SPAWN_GAP = 3;

function clearRockPosition(
  point: WorldPoint,
  radius: number,
  placed: readonly LocalAsteroid[],
  width: number,
  height: number
): boolean {
  if (
    point.x < radius ||
    point.x > width - radius ||
    point.y < radius ||
    point.y > height - radius
  ) {
    return false;
  }
  return placed.every((other) => {
    const distance = radius + other.radius * ASTEROID_VISUAL_BOUND + SPAWN_GAP;
    return (point.x - other.position.x) ** 2 + (point.y - other.position.y) ** 2 >= distance ** 2;
  });
}

function clearRockSpawn(
  rock: LocalAsteroid,
  placed: readonly LocalAsteroid[],
  width: number,
  height: number,
  random: () => number
): WorldPoint {
  const radius = rock.radius * ASTEROID_VISUAL_BOUND;
  const clear = (point: WorldPoint) => clearRockPosition(point, radius, placed, width, height);
  if (clear(rock.position)) return rock.position;
  const sideBias = rock.position.x < width / 2 ? 0.22 : 0.78;
  for (let attempt = 0; attempt < 96; attempt += 1) {
    const candidate =
      rock.kind === 'resource'
        ? {
            x: width * (sideBias + (random() - 0.5) * 0.42),
            y: height * (0.12 + random() * 0.76),
          }
        : {
            x: radius + random() * (width - radius * 2),
            y: radius + random() * (height - radius * 2),
          };
    if (clear(candidate)) return candidate;
  }
  // Deterministic bounded fallback, without dropping ore or debris on a crowded seed.
  for (let y = radius; y <= height - radius; y += 16) {
    for (let x = radius; x <= width - radius; x += 16) {
      if (clear({ x, y })) return { x, y };
    }
  }
  throw new Error('No clear spawn position for asteroid ' + rock.id);
}

function placeGeneratedAsteroids(
  asteroids: LocalAsteroid[],
  seed: number,
  width: number,
  height: number
): LocalAsteroid[] {
  const random = createRandom(seed ^ 0x7f4a7c15);
  const placed: LocalAsteroid[] = [];
  for (const rock of asteroids) {
    rock.position = clearRockSpawn(rock, placed, width, height, random);
    placed.push(rock);
  }
  return asteroids;
}

export function generateMiningSpace(
  sourceLocationId: string,
  seed: number,
  resourceIds?: readonly string[],
  density: 'sparse' | 'standard' | 'empty' = 'standard'
): LocalSpaceInstance {
  const width = COMBAT_MAP_WIDTH;
  const height = COMBAT_MAP_HEIGHT;
  const random = createRandom(seed);

  return {
    id: `${sourceLocationId}-${seed}`,
    sourceLocationId,
    seed,
    width,
    height,
    asteroids:
      density === 'empty'
        ? []
        : placeGeneratedAsteroids(
            [
              ...createResourceAsteroids(seed, random, width, height, resourceIds, density),
              ...createDebris(seed, random, width, height, density),
            ],
            seed,
            width,
            height
          ),
    chunks: [],
    ship: {
      position: seededLocalGate(width, height, seed),
      velocity: { x: 0, y: 0 },
      headingRadians: 0,
      get speed() {
        return (
          this.velocity.x * Math.cos(this.headingRadians) +
          this.velocity.y * Math.sin(this.headingRadians)
        );
      },
      turnRateRadiansPerSecond: 0,
      angularThrust: 0,
      lateralThrust: 0,
      longitudinalThrust: 0,
    },
  };
}
