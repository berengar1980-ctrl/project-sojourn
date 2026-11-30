import type { WorldLocation, WorldPoint } from '../../core/world-types';
import { mapLocationVisualRadius } from './map-visual-scale';
import type { DangerFogSample } from './star-map-danger-fog-field';

type DangerBand = keyof DangerFogSample;
type FogLocation = Pick<WorldLocation, 'position' | 'radius' | 'kind' | 'dangerLevel'>;

export interface LocationFogAnchor {
  readonly position: WorldPoint;
  readonly band: DangerBand;
  readonly core: number;
  readonly extent: number;
}

function bandFor(location: FogLocation): DangerBand {
  return location.dangerLevel <= 1 ? 'green' : location.dangerLevel === 2 ? 'yellow' : 'red';
}

/** Keep the complete overview symbol inside the correct band, not just its center. */
export function createLocationFogAnchors(
  locations: readonly FogLocation[]
): readonly LocationFogAnchor[] {
  return locations.map((location) => {
    const band = bandFor(location);
    const nearest = locations.reduce((distance, other) => {
      if (bandFor(other) === band) return distance;
      const gap = Math.hypot(
        location.position.x - other.position.x,
        location.position.y - other.position.y
      );
      return Math.min(distance, gap);
    }, Number.POSITIVE_INFINITY);
    // The atlas uses 16-unit pixels. Include their interpolation margin.
    const desired = Math.max(location.radius, mapLocationVisualRadius(location, 1) / 0.16) + 16;
    const core = Math.min(desired, nearest * 0.48);
    return {
      position: location.position,
      band,
      core,
      extent: core + Math.max(100, core * 0.85),
    };
  });
}

function anchorInfluence(anchor: LocationFogAnchor, point: WorldPoint): number {
  const distance = Math.hypot(point.x - anchor.position.x, point.y - anchor.position.y);
  if (distance <= anchor.core) return 1;
  if (distance >= anchor.extent) return 0;
  const t = (distance - anchor.core) / (anchor.extent - anchor.core);
  return 1 - t * t * (3 - 2 * t);
}

/** Smooth local correction after the original organic warp. No routing changes. */
export function applyLocationFog(
  base: DangerFogSample,
  point: WorldPoint,
  anchors: readonly LocationFogAnchor[]
): DangerFogSample {
  if (!anchors.length) return base;
  const influence = { green: 0, yellow: 0, red: 0 };
  for (const anchor of anchors) {
    if (Math.abs(point.x - anchor.position.x) >= anchor.extent) continue;
    const amount = anchorInfluence(anchor, point);
    influence[anchor.band] = Math.max(influence[anchor.band], amount);
  }
  const { green, yellow, red } = influence;
  const maximum = Math.max(green, yellow, red);
  if (!maximum) return base;

  // A full-strength core wins even if a different band's feather overlaps it.
  const g = green * (1 - Math.max(yellow, red));
  const y = yellow * (1 - Math.max(green, red));
  const r = red * (1 - Math.max(green, yellow));
  const total = g + y + r;
  if (!total) return base;
  const wisps =
    0.88 +
    0.08 * Math.sin(point.x * 0.0064 + point.y * 0.0049) +
    0.04 * Math.cos(point.x * 0.0128 - point.y * 0.0077);
  const local = (maximum * wisps) / total;
  const original = 1 - maximum;
  return {
    green: base.green * original + g * local,
    yellow: base.yellow * original + y * local,
    red: base.red * original + r * local,
  };
}
