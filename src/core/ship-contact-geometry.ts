import type { ShipDefinition, ShipHardpoints } from './ship-types';
import { shipAssetLocalPoint, shipAssetMetersPerPixel } from './ship-asset-scale';
import type { WorldPoint } from './world-types';
import { contactAxis, rotatePoint } from './field-geometry';

export interface HullWorldGeometry {
  readonly centerOffset: WorldPoint;
  readonly radiusX: number;
  readonly radiusY: number;
}

export interface ShieldWorldGeometry extends HullWorldGeometry {
  readonly hull?: HullWorldGeometry;
}

export function createShieldWorldGeometry(
  hardpoints: ShipHardpoints,
  nominalLengthMeters: number
): ShieldWorldGeometry {
  const scale = shipAssetMetersPerPixel(hardpoints, nominalLengthMeters);
  const hull = hardpoints.hull;
  const hullGeometry: HullWorldGeometry = hull
    ? {
        centerOffset: shipAssetLocalPoint(
          hardpoints,
          { x: hull.centerX, y: hull.centerY },
          nominalLengthMeters
        ),
        radiusX: hull.radiusX * scale,
        radiusY: hull.radiusY * scale,
      }
    : { centerOffset: { x: 0, y: 0 }, ...combatHullRadii(nominalLengthMeters) };
  return {
    centerOffset: shipAssetLocalPoint(
      hardpoints,
      { x: hardpoints.shield.centerX, y: hardpoints.shield.centerY },
      nominalLengthMeters
    ),
    radiusX: hardpoints.shield.radiusX * scale,
    radiusY: hardpoints.shield.radiusY * scale,
    hull: hullGeometry,
  };
}

const shieldGeometries = new WeakMap<ShipDefinition, ShieldWorldGeometry>();

/** Ship definitions are immutable; live poses are never cached here. */
export function shipShieldGeometry(ship: ShipDefinition): ShieldWorldGeometry {
  let geometry = shieldGeometries.get(ship);
  if (!geometry) {
    geometry = createShieldWorldGeometry(ship.sprite.hardpoints, ship.nominalLengthMeters);
    shieldGeometries.set(ship, geometry);
  }
  return geometry;
}

export function shieldWorldCenter(
  position: WorldPoint,
  headingRadians: number,
  geometry: ShieldWorldGeometry
): WorldPoint {
  const offset = rotatePoint(geometry.centerOffset, headingRadians);
  return { x: position.x + offset.x, y: position.y + offset.y };
}

/** The legacy combat hull envelope is a separate contact policy, not a shield. */
export function combatHullRadii(
  nominalLengthMeters: number,
  geometry?: Pick<ShieldWorldGeometry, 'radiusX' | 'radiusY' | 'hull'>
): { radiusX: number; radiusY: number } {
  if (geometry?.hull) return { radiusX: geometry.hull.radiusX, radiusY: geometry.hull.radiusY };
  return {
    radiusX: Math.max(5, nominalLengthMeters * 0.5 * 0.88),
    radiusY: Math.max(4, nominalLengthMeters * 0.34 * 0.88),
  };
}

/** Physical contact envelope selects the active shield or the underlying hull. */
export function shipPhysicalContactGeometry(
  nominalLengthMeters: number,
  shield: ShieldWorldGeometry,
  shieldActive: boolean
): ShieldWorldGeometry {
  if (shieldActive) return shield;
  if (shield.hull) return shield.hull;
  return {
    centerOffset: { x: 0, y: 0 },
    ...combatHullRadii(nominalLengthMeters, shield),
  };
}

export function orientedHullRadius(
  nx: number,
  ny: number,
  headingRadians: number,
  radiusX: number,
  radiusY: number
): number {
  const cos = Math.cos(headingRadians);
  const sin = Math.sin(headingRadians);
  const localX = nx * cos + ny * sin;
  const localY = -nx * sin + ny * cos;
  return 1 / Math.hypot(localX / radiusX, localY / radiusY);
}

/** Conservative navigation envelope, distinct from actual oriented hull contact. */
export function shipShieldFootprint(
  ship: ShipDefinition,
  position: WorldPoint,
  headingRadians: number
): { readonly position: WorldPoint; readonly radius: number } {
  const geometry = shipShieldGeometry(ship);
  return {
    position: shieldWorldCenter(position, headingRadians, geometry),
    radius: Math.max(geometry.radiusX, geometry.radiusY),
  };
}

export interface OrientedContactEnvelope {
  readonly center: WorldPoint;
  readonly headingRadians: number;
  readonly radiusX: number;
  readonly radiusY: number;
}

/** Historical combat separation tolerance, shared by all mobile ship pairs. */
export const SHIP_PAIR_CONTACT_SLOP = 0.01;

/** The live pose and shield charge select one common physical envelope. */
export function shipContactEnvelope(
  position: WorldPoint,
  headingRadians: number,
  length: number,
  shield: ShieldWorldGeometry,
  shieldActive: boolean
): OrientedContactEnvelope {
  const geometry = shipPhysicalContactGeometry(length, shield, shieldActive);
  return {
    center: shieldWorldCenter(position, headingRadians, geometry),
    headingRadians,
    radiusX: Math.max(0.01, geometry.radiusX),
    radiusY: Math.max(0.01, geometry.radiusY),
  };
}

/** Shared oriented-circle-support contact geometry, for either hull or shield. */
export function orientedEnvelopeContact(
  first: OrientedContactEnvelope,
  second: OrientedContactEnvelope
): {
  readonly distance: number;
  readonly required: number;
  readonly normal: WorldPoint;
  readonly firstRadius: number;
} {
  const { distance, normal } = contactAxis(
    second.center.x - first.center.x,
    second.center.y - first.center.y
  );
  const firstRadius = orientedHullRadius(
    normal.x,
    normal.y,
    first.headingRadians,
    first.radiusX,
    first.radiusY
  );
  const secondRadius = orientedHullRadius(
    -normal.x,
    -normal.y,
    second.headingRadians,
    second.radiusX,
    second.radiusY
  );
  return { distance, normal, firstRadius, required: firstRadius + secondRadius };
}
