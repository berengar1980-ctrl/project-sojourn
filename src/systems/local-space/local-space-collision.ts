import type { LocalAsteroid, LocalShipState } from '../../core/local-space-types';
import { rotatePoint as rotate } from '../../core/field-geometry';
import { shieldWorldCenter, type ShieldWorldGeometry } from '../../core/ship-contact-geometry';
import type { WorldPoint } from '../../core/world-types';
import {
  applyAngularImpulseAtPoint,
  pointVelocity,
  rotationalMassTerm,
} from './local-space-physics';
import { resolveContactImpulse, separateContactBodies } from '../../core/contact-impulse';
import { localAsteroidContactRadius } from './local-asteroid-footprint';
import {
  compoundContact,
  rockContactBody,
  rockPairBound,
  rockPairContact,
  shieldContactBody,
} from '../../core/compound-contact';

export { createShieldWorldGeometry } from '../../core/ship-contact-geometry';
export type { ShieldWorldGeometry } from '../../core/ship-contact-geometry';

export interface ShieldCollisionImpact {
  readonly asteroidId: string;
  readonly point: WorldPoint;
  readonly normal: WorldPoint;
  readonly surfaceAnchor: WorldPoint;
  readonly mass: number;
  /** Present on physical field-body contacts, not synthetic ship-pair hits. */
  readonly asteroidMassRatio?: number;
  readonly impactSpeed: number;
  readonly kineticEnergy: number;
}

function dot(a: WorldPoint, b: WorldPoint): number {
  return a.x * b.x + a.y * b.y;
}

function normalized(point: WorldPoint): WorldPoint {
  const length = Math.max(0.001, Math.hypot(point.x, point.y));
  return { x: point.x / length, y: point.y / length };
}

function separationVector(
  local: WorldPoint,
  asteroidRadius: number,
  shield: ShieldWorldGeometry
): WorldPoint {
  const radiusX = shield.radiusX + asteroidRadius;
  const radiusY = shield.radiusY + asteroidRadius;
  const metric = Math.hypot(local.x / radiusX, local.y / radiusY);
  if (metric >= 1) return { x: 0, y: 0 };
  if (metric < 0.0001) return { x: -(radiusX + 2), y: 0 };

  const boundaryScale = 1 / metric;
  return {
    x: local.x * (boundaryScale - 1),
    y: local.y * (boundaryScale - 1),
  };
}

function shieldRestitution(asteroid: LocalAsteroid): number {
  return asteroid.routeBlocking ? 0.1 : asteroid.kind === 'debris' ? 0.72 : 0.5;
}

function shieldEnergyBoost(impactSpeed: number, asteroid: LocalAsteroid): number {
  if (asteroid.routeBlocking) return 0;
  const baseBoost = asteroid.kind === 'debris' ? 1.4 : 0.8;
  return Math.min(4, baseBoost + impactSpeed * 0.05);
}

export function resolveShieldCollisions(
  ship: Pick<LocalShipState, 'position' | 'headingRadians'>,
  shipVelocity: WorldPoint,
  asteroids: readonly LocalAsteroid[],
  shield: ShieldWorldGeometry,
  shipMass: number,
  onContact?: (asteroid: LocalAsteroid) => void,
  claimImpact?: (asteroid: LocalAsteroid) => boolean
): ShieldCollisionImpact[] {
  const impacts: ShieldCollisionImpact[] = [];

  for (const asteroid of asteroids) {
    const center = shieldWorldCenter(ship.position, ship.headingRadians, shield);
    const beforeX = ship.position.x;
    const beforeY = ship.position.y;
    const impact = resolveShieldContact(
      ship,
      shipVelocity,
      asteroid,
      shield,
      shipMass,
      center,
      claimImpact
    );
    if (impact) impacts.push(impact);
    if (impact || ship.position.x !== beforeX || ship.position.y !== beforeY) onContact?.(asteroid);
  }

  return impacts;
}

function usesCompoundContact(asteroid: LocalAsteroid): boolean {
  return asteroid.contactGeometry === 'silhouette' || asteroid.contactEllipse !== undefined;
}

/** A massive depot must not turn its entire station mass into ship damage. */
function shieldImpactMass(asteroid: LocalAsteroid, shipMass: number): number {
  const mass = asteroid.physics.mass;
  return asteroid.contactEllipse ? (shipMass * mass) / (shipMass + mass) : mass;
}

function resolveShieldContact(
  ship: Pick<LocalShipState, 'position' | 'headingRadians'>,
  shipVelocity: WorldPoint,
  asteroid: LocalAsteroid,
  shield: ShieldWorldGeometry,
  shipMass: number,
  center: WorldPoint,
  claimImpact?: (asteroid: LocalAsteroid) => boolean
): ShieldCollisionImpact | null {
  const relative = { x: asteroid.position.x - center.x, y: asteroid.position.y - center.y };
  const contactRadius = localAsteroidContactRadius(asteroid);
  const maximumDistance = contactRadius + Math.max(shield.radiusX, shield.radiusY);
  if (relative.x * relative.x + relative.y * relative.y > maximumDistance * maximumDistance)
    return null;
  const local = rotate(relative, -ship.headingRadians);
  const compound = usesCompoundContact(asteroid);
  const contact = compound
    ? compoundContact(
        shieldContactBody(center, ship.headingRadians, shield.radiusX, shield.radiusY),
        rockContactBody(asteroid)
      )
    : null;
  if (compound && !contact) return null;
  const separationLocal = contact
    ? rotate(
        {
          x: contact.normal.x * (contact.depth + 0.5),
          y: contact.normal.y * (contact.depth + 0.5),
        },
        -ship.headingRadians
      )
    : separationVector(local, contactRadius, shield);
  if (separationLocal.x === 0 && separationLocal.y === 0) return null;

  const separationWorld = rotate(separationLocal, ship.headingRadians);
  const normal = contact?.normal ?? normalized(separationWorld);
  const originalAsteroidPosition = { ...asteroid.position };
  const contactPoint = contact?.point ?? {
    x: originalAsteroidPosition.x - normal.x * contactRadius,
    y: originalAsteroidPosition.y - normal.y * contactRadius,
  };
  const localContact = rotate(
    { x: contactPoint.x - center.x, y: contactPoint.y - center.y },
    -ship.headingRadians
  );
  const surfaceMetric =
    Math.hypot(localContact.x / shield.radiusX, localContact.y / shield.radiusY) || 1;
  const surfaceAnchor = {
    x: localContact.x / (surfaceMetric * shield.radiusX),
    y: localContact.y / (surfaceMetric * shield.radiusY),
  };
  const velocityAtContact = pointVelocity(asteroid, contactPoint);
  const relativeVelocity = {
    x: velocityAtContact.x - shipVelocity.x,
    y: velocityAtContact.y - shipVelocity.y,
  };
  const impactSpeed = Math.max(0, -dot(relativeVelocity, normal));
  const impactMass = shieldImpactMass(asteroid, shipMass);
  const impact =
    impactSpeed > 0.01 && (claimImpact?.(asteroid) ?? true)
      ? {
          asteroidId: asteroid.id,
          point: contactPoint,
          normal,
          surfaceAnchor,
          mass: impactMass,
          asteroidMassRatio: asteroid.physics.mass / Math.max(1, shipMass),
          impactSpeed,
          kineticEnergy: 0.5 * impactMass * impactSpeed * impactSpeed,
        }
      : null;

  const penetration = contact
    ? contact.depth + 2.5
    : Math.hypot(separationWorld.x, separationWorld.y) + 2;
  const shipBody = { position: ship.position, velocity: shipVelocity, mass: shipMass };
  const asteroidBody = {
    position: asteroid.position,
    velocity: asteroid.physics.velocity,
    mass: asteroid.physics.mass,
  };
  if (impactSpeed > 0.01) {
    // A chain contact may make this pair close again in the same step.
    // Stop penetration, but never award a second restitution kick or impact.
    const targetRelativeOutwardSpeed = impact
      ? impactSpeed * shieldRestitution(asteroid) + shieldEnergyBoost(impactSpeed, asteroid)
      : 0;
    const impulseMagnitude = resolveContactImpulse(
      shipBody,
      asteroidBody,
      normal,
      targetRelativeOutwardSpeed,
      rotationalMassTerm(asteroid, contactPoint, normal),
      -impactSpeed
    );
    applyAngularImpulseAtPoint(
      asteroid,
      { x: normal.x * impulseMagnitude, y: normal.y * impulseMagnitude },
      contactPoint
    );
  }
  separateContactBodies(shipBody, asteroidBody, normal, penetration);
  return impact;
}

function collisionNormal(a: LocalAsteroid, b: LocalAsteroid): WorldPoint {
  const delta = {
    x: b.position.x - a.position.x,
    y: b.position.y - a.position.y,
  };
  if (Math.hypot(delta.x, delta.y) < 0.001) return { x: 1, y: 0 };
  return normalized(delta);
}

function asteroidContactBody(asteroid: LocalAsteroid) {
  return {
    position: asteroid.position,
    velocity: asteroid.physics.velocity,
    mass: asteroid.physics.mass,
  };
}

function resolvePairImpulse(
  a: LocalAsteroid,
  b: LocalAsteroid,
  normal: WorldPoint,
  contactPoint: WorldPoint
): void {
  const velocityA = pointVelocity(a, contactPoint);
  const velocityB = pointVelocity(b, contactPoint);
  const relativeVelocity = {
    x: velocityB.x - velocityA.x,
    y: velocityB.y - velocityA.y,
  };
  const closingSpeed = dot(relativeVelocity, normal);
  if (closingSpeed >= 0) return;

  const angularInverseMass =
    rotationalMassTerm(a, contactPoint, normal) + rotationalMassTerm(b, contactPoint, normal);
  const restitution = a.kind === 'debris' || b.kind === 'debris' ? 0.32 : 0.22;
  const impulseMagnitude = resolveContactImpulse(
    asteroidContactBody(a),
    asteroidContactBody(b),
    normal,
    -closingSpeed * restitution,
    angularInverseMass,
    closingSpeed
  );
  const impulse = {
    x: normal.x * impulseMagnitude,
    y: normal.y * impulseMagnitude,
  };
  applyAngularImpulseAtPoint(a, { x: -impulse.x, y: -impulse.y }, contactPoint);
  applyAngularImpulseAtPoint(b, impulse, contactPoint);
}

const COLLISION_CELL_SIZE = 160;

function collisionBuckets(asteroids: readonly LocalAsteroid[]): Map<number, Map<number, number[]>> {
  const rows = new Map<number, Map<number, number[]>>();
  asteroids.forEach((asteroid, index) => {
    const column = Math.floor(asteroid.position.x / COLLISION_CELL_SIZE);
    const row = Math.floor(asteroid.position.y / COLLISION_CELL_SIZE);
    let columns = rows.get(row);
    if (!columns) {
      columns = new Map();
      rows.set(row, columns);
    }
    const bucket = columns.get(column);
    if (bucket) bucket.push(index);
    else columns.set(column, [index]);
  });
  return rows;
}

/**
 * A circular fragment receives the shield impulse through its actual radial contact.
 * SAT support vertices on a long station face can otherwise invent a large lever arm.
 */
function depotCircleContactPoint(
  a: LocalAsteroid,
  b: LocalAsteroid,
  normal: WorldPoint
): WorldPoint | undefined {
  if (a.contactEllipse && !usesCompoundContact(b)) {
    const radius = localAsteroidContactRadius(b);
    return { x: b.position.x - normal.x * radius, y: b.position.y - normal.y * radius };
  }
  if (b.contactEllipse && !usesCompoundContact(a)) {
    const radius = localAsteroidContactRadius(a);
    return { x: a.position.x + normal.x * radius, y: a.position.y + normal.y * radius };
  }
  return undefined;
}

function resolveCollisionPair(a: LocalAsteroid, b: LocalAsteroid, impulses: boolean): boolean {
  const maximumDistance = rockPairBound(a) + rockPairBound(b);
  const dx = b.position.x - a.position.x;
  const dy = b.position.y - a.position.y;
  if (dx * dx + dy * dy >= maximumDistance * maximumDistance) return false;

  const compound = usesCompoundContact(a) || usesCompoundContact(b);
  const contact = compound ? rockPairContact(a, b) : null;
  if (compound && !contact) return false;

  const distance = Math.hypot(dx, dy);
  const normal = contact?.normal ?? collisionNormal(a, b);
  const overlap = contact?.depth ?? maximumDistance - distance;
  const radialPoint = depotCircleContactPoint(a, b, normal);
  const defaultPoint = {
    x: a.position.x + normal.x * localAsteroidContactRadius(a),
    y: a.position.y + normal.y * localAsteroidContactRadius(a),
  };
  const contactPoint = radialPoint ?? contact?.point ?? defaultPoint;
  if (impulses) resolvePairImpulse(a, b, normal, contactPoint);
  separateContactBodies(asteroidContactBody(a), asteroidContactBody(b), normal, overlap);
  return overlap > 0.001;
}

/** One spatial-grid pass, exported for broad-phase parity tests. */
export function resolveAsteroidCollisionPass(
  asteroids: readonly LocalAsteroid[],
  impulses = true
): boolean {
  const buckets = collisionBuckets(asteroids);
  let moved = false;
  // Standard mining fields use one cell. Large ship sections can overlap
  // objects two cells away; expand only when oversized obstacles exist.
  let maxRadius = 0;
  for (const body of asteroids) {
    maxRadius = Math.max(maxRadius, rockPairBound(body));
  }

  asteroids.forEach((asteroid, first) => {
    const column = Math.floor(asteroid.position.x / COLLISION_CELL_SIZE);
    const row = Math.floor(asteroid.position.y / COLLISION_CELL_SIZE);

    const reachDistance = rockPairBound(asteroid) + maxRadius;
    const reach = Math.max(1, Math.ceil(reachDistance / COLLISION_CELL_SIZE));
    for (let rowOffset = -reach; rowOffset <= reach; rowOffset += 1) {
      const columns = buckets.get(row + rowOffset);
      if (!columns) continue;
      for (let columnOffset = -reach; columnOffset <= reach; columnOffset += 1) {
        const candidates = columns.get(column + columnOffset);
        if (!candidates) continue;
        for (const second of candidates) {
          if (second <= first) continue;
          if (resolveCollisionPair(asteroid, asteroids[second]!, impulses)) moved = true;
        }
      }
    }
  });
  return moved;
}

/** Rebuild the spatial grid after displacement; correction passes never add restitution kicks. */
export function resolveAsteroidCollisions(asteroids: readonly LocalAsteroid[]): void {
  for (let pass = 0; pass < 3; pass += 1) {
    if (!resolveAsteroidCollisionPass(asteroids, pass === 0)) break;
  }
}
