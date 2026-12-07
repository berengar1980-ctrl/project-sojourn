import type { PlanetRingStyle, WorldPoint } from '../../core/world-types';
import { mapBackgroundSeed } from './map-visual-scale';

export interface RingOrientation {
  readonly yaw: number;
  readonly tilt: number;
}

interface RingPoint extends WorldPoint {
  readonly depth: number;
}

/** Project the same ring plane into the tilted map, retaining its major radius. */
export function projectPlanetRing(
  angle: number,
  radius: number,
  ratio: number,
  orientation: RingOrientation
): RingPoint {
  const x = Math.cos(angle) * radius;
  const y = Math.sin(angle) * radius * ratio;
  const z = Math.sin(angle) * radius * Math.sqrt(1 - ratio * ratio);
  const a = orientation.yaw - 0.22;
  const rotatedX = x * Math.cos(a) - y * Math.sin(a);
  const rotatedY = x * Math.sin(a) + y * Math.cos(a);
  return {
    x: rotatedX,
    y: rotatedY * Math.cos(orientation.tilt) - z * Math.sin(orientation.tilt),
    depth: rotatedY * Math.sin(orientation.tilt) + z * Math.cos(orientation.tilt),
  };
}

function traceProjectedRing(
  context: CanvasRenderingContext2D,
  radius: number,
  ratio: number,
  front: boolean,
  orientation: RingOrientation
): void {
  const a = projectPlanetRing(0, radius, ratio, orientation).depth;
  const b = projectPlanetRing(Math.PI / 2, radius, ratio, orientation).depth;
  const start = Math.atan2(b, a) - Math.PI / 2 + (front ? 0 : Math.PI);
  context.beginPath();
  for (let index = 0; index <= 48; index += 1) {
    const point = projectPlanetRing(start + (index * Math.PI) / 48, radius, ratio, orientation);
    if (index === 0) context.moveTo(point.x, point.y);
    else context.lineTo(point.x, point.y);
  }
  context.stroke();
}

export class PlanetRingRenderer {
  constructor(private readonly context: CanvasRenderingContext2D) {}

  drawBack(
    style: PlanetRingStyle,
    id: string,
    point: WorldPoint,
    radius: number,
    orientation?: RingOrientation
  ): void {
    if (style === 'asteroid') {
      this.drawAsteroidRing(id, point, radius, false, orientation);
      return;
    }
    this.drawBand(style, point, radius, false, orientation);
  }

  drawFront(
    style: PlanetRingStyle,
    point: WorldPoint,
    radius: number,
    orientation?: RingOrientation,
    id = ''
  ): void {
    if (style === 'asteroid') {
      if (orientation) this.drawAsteroidRing(id, point, radius, true, orientation);
      return;
    }
    this.drawBand(style, point, radius, true, orientation);
  }

  private drawBand(
    style: Exclude<PlanetRingStyle, 'asteroid'>,
    point: WorldPoint,
    radius: number,
    front: boolean,
    orientation?: RingOrientation
  ): void {
    const context = this.context;
    const outer = style === 'broad' ? radius * 1.85 : radius * 1.55;
    const width = style === 'broad' ? Math.max(3, radius * 0.22) : Math.max(1.5, radius * 0.08);
    context.save();
    context.translate(point.x, point.y);
    if (!orientation) context.rotate(-0.22);
    context.strokeStyle =
      style === 'broad' ? 'rgba(191, 179, 154, .62)' : 'rgba(194, 206, 211, .5)';
    context.lineWidth = width;
    this.traceBand(outer, 0.33, front, orientation);
    if (style === 'broad') {
      context.strokeStyle = 'rgba(105, 119, 125, .55)';
      context.lineWidth = Math.max(1, width * 0.28);
      this.traceBand(outer * 0.82, 0.27 / 0.82, front, orientation);
    }
    context.restore();
  }

  private traceBand(
    radius: number,
    ratio: number,
    front: boolean,
    orientation?: RingOrientation
  ): void {
    const context = this.context;
    if (orientation) {
      traceProjectedRing(context, radius, ratio, front, orientation);
      return;
    }
    context.beginPath();
    context.ellipse(
      0,
      0,
      radius,
      radius * ratio,
      0,
      front ? 0 : Math.PI,
      front ? Math.PI : Math.PI * 2
    );
    context.stroke();
  }

  private drawAsteroidRing(
    id: string,
    point: WorldPoint,
    radius: number,
    front: boolean,
    orientation?: RingOrientation
  ): void {
    const context = this.context;
    const seed = mapBackgroundSeed(id);
    context.save();
    context.fillStyle = 'rgba(160, 151, 137, .72)';
    for (let index = 0; index < 34; index += 1) {
      const angle = (index / 34) * Math.PI * 2 + ((seed >>> (index % 16)) & 7) * 0.012;
      const spread = (((seed + index * 97) >>> 3) % 100) / 100;
      const orbit = radius * (1.45 + spread * 0.42);
      const projected = orientation
        ? projectPlanetRing(angle, orbit, 0.38, orientation)
        : { x: Math.cos(angle) * orbit, y: Math.sin(angle) * orbit * 0.38, depth: -1 };
      const isFront = projected.depth >= 0;
      if (orientation && isFront !== front) continue;
      const size = 0.8 + (((seed + index * 43) >>> 5) % 8) / 8;
      context.beginPath();
      context.arc(point.x + projected.x, point.y + projected.y, size, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }
}
