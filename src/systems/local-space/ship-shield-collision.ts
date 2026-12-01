import { DRONE_SHIELD_RADIUS_METERS, isSecurityDrone } from '../../core/security-drone';
import type { LocalShipState } from '../../core/local-space-types';
import type { ShipDefinition } from '../../core/ship-types';
import type { WorldPoint } from '../../core/world-types';
import {
  circleCandidateQuery,
  contactAxis,
  contactCandidate,
} from '../../core/field-geometry';
import {
  orientedEnvelopeContact,
  orientedHullRadius,
  shieldWorldCenter,
  shipShieldGeometry,
  type OrientedContactEnvelope,
} from '../../core/ship-contact-geometry';
import { circularContactMass, shipContactMassProperties } from '../../core/ship-contact-mass';
import { resolveTranslationalPairContact } from '../../core/contact-impulse';

export interface LocalShieldShipBody {
  readonly id: string;
  readonly ship: ShipDefinition;
  readonly state: Pick<LocalShipState, 'position' | 'headingRadians' | 'velocity'>;
}

export interface ShipShieldCollision {
  readonly firstId: string;
  readonly secondId: string;
  readonly point: WorldPoint;
  readonly normal: WorldPoint;
  readonly closingDistance: number;
}

function maximumShieldRadius(body: LocalShieldShipBody): number {
  if (isSecurityDrone(body.id)) return DRONE_SHIELD_RADIUS_METERS;
  const geometry = shipShieldGeometry(body.ship);
  return Math.max(0.01, Math.abs(geometry.radiusX), Math.abs(geometry.radiusY));
}

function shieldCenter(body: LocalShieldShipBody): WorldPoint {
  if (isSecurityDrone(body.id)) return body.state.position;
  const geometry = shipShieldGeometry(body.ship);
  return shieldWorldCenter(body.state.position, body.state.headingRadians, geometry);
}

function contactMass(body: LocalShieldShipBody): number {
  if (isSecurityDrone(body.id)) return circularContactMass(DRONE_SHIELD_RADIUS_METERS);
  const geometry = shipShieldGeometry(body.ship);
  return shipContactMassProperties(body.ship.nominalLengthMeters, geometry).mass;
}

function shieldEnvelope(body: LocalShieldShipBody): OrientedContactEnvelope {
  const geometry = shipShieldGeometry(body.ship);
  const drone = isSecurityDrone(body.id);
  return {
    center: shieldCenter(body),
    headingRadians: body.state.headingRadians,
    radiusX: drone ? DRONE_SHIELD_RADIUS_METERS : Math.max(0.01, Math.abs(geometry.radiusX)),
    radiusY: drone ? DRONE_SHIELD_RADIUS_METERS : Math.max(0.01, Math.abs(geometry.radiusY)),
  };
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
      const firstCenter = shieldCenter(first);
      const secondCenter = shieldCenter(second);
      const dx = secondCenter.x - firstCenter.x;
      const dy = secondCenter.y - firstCenter.y;
      const maximum = maximumShieldRadius(first) + maximumShieldRadius(second);
      if (!contactCandidate(dx, dy, maximum + 0.000001)) continue;
      const { distance, normal, required, firstRadius } = orientedEnvelopeContact(
        shieldEnvelope(first),
        shieldEnvelope(second)
      );
      if (distance >= required) continue;

      const firstMass = contactMass(first);
      const secondMass = contactMass(second);
      const firstBody = { ...first.state, mass: firstMass };
      const secondBody = { ...second.state, mass: secondMass };
      const overlap = required - distance + 0.5;
      resolveTranslationalPairContact(firstBody, secondBody, normal, overlap);

      impacts.push({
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
  body.state.position = {
    x: body.state.position.x - towardObstacle.x * overlap,
    y: body.state.position.y - towardObstacle.y * overlap,
  };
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
  obstacles: readonly ShieldCircleObstacle[]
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
        const hit = resolveShieldObstacleContact(body, obstacles[index]!, center);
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
