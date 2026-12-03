import type { LocalShipState } from '../../core/local-space-types';
import type { ShipDefinition } from '../../core/ship-types';
import type { WorldPoint } from '../../core/world-types';
import {
  circleCandidateQuery,
  contactAxis,
  contactCandidate,
  rotatePoint,
} from '../../core/field-geometry';
import {
  orientedEnvelopeContact,
  orientedHullRadius,
  shipContactEnvelope,
  SHIP_PAIR_CONTACT_SLOP,
  shipShieldGeometry,
  type OrientedContactEnvelope,
} from '../../core/ship-contact-geometry';
import { shipContactMassProperties } from '../../core/ship-contact-mass';
import { resolveTranslationalPairContact } from '../../core/contact-impulse';
import type { ShieldCollisionImpact } from './local-space-collision';

export interface LocalShieldShipBody {
  readonly id: string;
  readonly ship: ShipDefinition;
  readonly shieldActive?: boolean | undefined;
  readonly state: Pick<LocalShipState, 'position' | 'headingRadians' | 'velocity'>;
}

export interface ShipShieldCollision {
  readonly firstId: string;
  readonly secondId: string;
  readonly point: WorldPoint;
  readonly normal: WorldPoint;
  readonly closingDistance: number;
  readonly firstImpact?: ShieldCollisionImpact;
  readonly secondImpact?: ShieldCollisionImpact;
}

function maximumShieldRadius(body: LocalShieldShipBody): number {
  const envelope = shieldEnvelope(body);
  return Math.max(envelope.radiusX, envelope.radiusY);
}

function shieldCenter(body: LocalShieldShipBody): WorldPoint {
  return shieldEnvelope(body).center;
}

function contactMass(body: LocalShieldShipBody): number {
  const geometry = shipShieldGeometry(body.ship);
  return shipContactMassProperties(body.ship.nominalLengthMeters, geometry).mass;
}

function shieldEnvelope(body: LocalShieldShipBody): OrientedContactEnvelope {
  return shipContactEnvelope(
    body.state.position,
    body.state.headingRadians,
    body.ship.nominalLengthMeters,
    shipShieldGeometry(body.ship),
    body.shieldActive ?? true
  );
}

function supportRadius(body: LocalShieldShipBody, directionWorld: WorldPoint): number {
  const envelope = shieldEnvelope(body);
  return orientedHullRadius(
    directionWorld.x,
    directionWorld.y,
    envelope.headingRadians,
    envelope.radiusX,
    envelope.radiusY
  );
}

function collisionPoint(a: WorldPoint, normal: WorldPoint, radius: number): WorldPoint {
  return {
    x: a.x + normal.x * radius,
    y: a.y + normal.y * radius,
  };
}

/** Adapt a real ship-pair impact to the existing shield damage and effect contract. */
function shipPairImpact(
  body: LocalShieldShipBody,
  other: LocalShieldShipBody,
  normal: WorldPoint,
  point: WorldPoint,
  speed: number,
  mass: number
): ShieldCollisionImpact {
  const envelope = shieldEnvelope(body);
  const local = rotatePoint(
    { x: point.x - envelope.center.x, y: point.y - envelope.center.y },
    -body.state.headingRadians
  );
  const metric = Math.hypot(local.x / envelope.radiusX, local.y / envelope.radiusY) || 1;
  return {
    asteroidId: other.id,
    point,
    normal,
    surfaceAnchor: {
      x: local.x / (metric * envelope.radiusX),
      y: local.y / (metric * envelope.radiusY),
    },
    mass,
    impactSpeed: speed,
    kineticEnergy: 0.5 * mass * speed * speed,
  };
}

export function resolveShipShieldCollisions(
  bodies: readonly LocalShieldShipBody[],
  shouldCollide: (firstId: string, secondId: string) => boolean = () => true
): readonly ShipShieldCollision[] {
  const impacts: ShipShieldCollision[] = [];

  for (let firstIndex = 0; firstIndex < bodies.length; firstIndex += 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < bodies.length; secondIndex += 1) {
      const first = bodies[firstIndex]!;
      const second = bodies[secondIndex]!;
      if (!shouldCollide(first.id, second.id)) continue;
      const firstEnvelope = shieldEnvelope(first);
      const secondEnvelope = shieldEnvelope(second);
      const firstCenter = firstEnvelope.center;
      const secondCenter = secondEnvelope.center;
      const dx = secondCenter.x - firstCenter.x;
      const dy = secondCenter.y - firstCenter.y;
      const maximum =
        Math.max(firstEnvelope.radiusX, firstEnvelope.radiusY) +
        Math.max(secondEnvelope.radiusX, secondEnvelope.radiusY);
      if (!contactCandidate(dx, dy, maximum + 0.000001)) continue;
      const { distance, normal, required, firstRadius } = orientedEnvelopeContact(
        firstEnvelope,
        secondEnvelope
      );
      if (distance >= required) continue;

      const firstMass = contactMass(first);
      const secondMass = contactMass(second);
      const firstBody = { ...first.state, mass: firstMass };
      const secondBody = { ...second.state, mass: secondMass };
      const overlap = required - distance + SHIP_PAIR_CONTACT_SLOP;
      const speed = Math.max(
        0,
        (first.state.velocity.x - second.state.velocity.x) * normal.x +
          (first.state.velocity.y - second.state.velocity.y) * normal.y
      );
      const point = collisionPoint(firstCenter, normal, firstRadius);
      const effectiveMass = (firstMass * secondMass) / (firstMass + secondMass);
      const pairImpacts =
        speed > 0.01
          ? {
              firstImpact: shipPairImpact(first, second, normal, point, speed, effectiveMass),
              secondImpact: shipPairImpact(
                second,
                first,
                { x: -normal.x, y: -normal.y },
                point,
                speed,
                effectiveMass
              ),
            }
          : {};
      resolveTranslationalPairContact(firstBody, secondBody, normal, overlap);

      impacts.push({
        ...pairImpacts,
        firstId: first.id,
        secondId: second.id,
        point: collisionPoint(firstCenter, normal, firstRadius),
        normal,
        closingDistance: overlap,
      });
    }
  }

  return impacts;
}

export interface ShieldCircleObstacle {
  readonly id: string;
  readonly position: WorldPoint;
  readonly radius: number;
}

export interface ShipObstacleCollision {
  readonly shipId: string;
  readonly obstacleId: string;
  readonly point: WorldPoint;
  readonly normal: WorldPoint;
  readonly closingDistance: number;
}

function resolveShieldObstacleContact(
  body: LocalShieldShipBody,
  obstacle: ShieldCircleObstacle,
  center: WorldPoint
): ShipObstacleCollision | null {
  const dx = obstacle.position.x - center.x;
  const dy = obstacle.position.y - center.y;
  const maximum = maximumShieldRadius(body) + Math.max(0, obstacle.radius);
  if (!contactCandidate(dx, dy, maximum + 0.000001)) return null;
  const { distance, normal: towardObstacle } = contactAxis(dx, dy);
  const shieldRadius = supportRadius(body, towardObstacle);
  const required = shieldRadius + Math.max(0, obstacle.radius);
  if (distance >= required) return null;
  const overlap = required - distance + 0.5;
  resolveTranslationalPairContact(
    { ...body.state, mass: contactMass(body) },
    { position: { ...obstacle.position }, velocity: { x: 0, y: 0 }, mass: 1e30 },
    towardObstacle,
    overlap,
    0
  );
  return {
    shipId: body.id,
    obstacleId: obstacle.id,
    point: {
      x: obstacle.position.x - towardObstacle.x * obstacle.radius,
      y: obstacle.position.y - towardObstacle.y * obstacle.radius,
    },
    normal: { x: -towardObstacle.x, y: -towardObstacle.y },
    closingDistance: overlap,
  };
}

export function resolveShipShieldObstacleCollisions(
  bodies: readonly LocalShieldShipBody[],
  obstacles: readonly ShieldCircleObstacle[],
  shouldCollide: (shipId: string, obstacleId: string) => boolean = () => true
): readonly ShipObstacleCollision[] {
  const impacts: ShipObstacleCollision[] = [];
  if (!bodies.length || !obstacles.length) return impacts;
  const query = circleCandidateQuery(obstacles);
  for (const body of bodies) {
    let from = 0;
    while (from < obstacles.length) {
      const center = shieldCenter(body);
      const candidates = query(center, maximumShieldRadius(body) + 0.000001, from);
      let moved = false;
      for (const index of candidates) {
        const obstacle = obstacles[index]!;
        if (!shouldCollide(body.id, obstacle.id)) continue;
        const hit = resolveShieldObstacleContact(body, obstacle, center);
        if (!hit) continue;
        impacts.push(hit);
        from = index + 1;
        moved = true;
        break;
      }
      if (!moved) break;
    }
  }
  return impacts;
}
