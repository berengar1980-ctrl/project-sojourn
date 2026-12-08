import type { WorldPoint } from '../../core/world-types';
import type { MapCamera } from './map-camera';

type Band = 'green' | 'yellow' | 'red';
interface FogAtlas {
  readonly worldWidth: number;
  readonly worldHeight: number;
  readonly defaultDanger: number;
  readonly originX: number;
  readonly originY: number;
  readonly extentWidth: number;
  readonly extentHeight: number;
  readonly layers: Readonly<Record<Band, HTMLCanvasElement>>;
}

interface RotatedAtlas {
  readonly canvas: HTMLCanvasElement;
  readonly center: WorldPoint;
  readonly size: number;
  readonly scale: number;
  readonly cosine: number;
  readonly sine: number;
}

const caches = new WeakMap<MapCamera, StellarFogProjection>();

/** Red ambient clouds are decorative, never another risk or navigation authority. */
function drawAmbientClouds(ctx: CanvasRenderingContext2D, atlas: FogAtlas): void {
  const lobes = [
    [0.14, 0.28, 0.38, 0.29, 0.19],
    [0.43, 0.17, 0.41, 0.23, 0.15],
    [0.77, 0.31, 0.42, 0.34, 0.19],
    [0.9, 0.75, 0.42, 0.32, 0.18],
    [0.48, 0.85, 0.39, 0.27, 0.17],
    [0.09, 0.72, 0.33, 0.31, 0.16],
    [0.55, 0.51, 0.33, 0.25, 0.1],
  ];
  for (const [x, y, rx, ry, alpha] of lobes) {
    ctx.save();
    ctx.translate(x! * atlas.worldWidth, y! * atlas.worldHeight);
    ctx.scale(rx! * atlas.worldWidth, ry! * atlas.worldHeight);
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, `rgba(169,74,66,${alpha})`);
    gradient.addColorStop(0.48, `rgba(154,58,66,${alpha! * 0.7})`);
    gradient.addColorStop(1, 'rgba(125,40,58,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
}

function atlasPoint(atlas: RotatedAtlas, point: WorldPoint): WorldPoint {
  const x = point.x - atlas.center.x;
  const y = point.y - atlas.center.y;
  return {
    x: atlas.size / 2 + (x * atlas.cosine - y * atlas.sine) * atlas.scale,
    y: atlas.size / 2 + (x * atlas.sine + y * atlas.cosine) * atlas.scale,
  };
}

/** A planar homography scales each horizontal scanline uniformly in x.
 * Cache the rotated world atlas and approximate y in narrow screen-space strips.
 */
class StellarFogProjection {
  private readonly rotated = document.createElement('canvas');
  private readonly viewport = document.createElement('canvas');
  private atlas: FogAtlas | null = null;
  private rotatedStamp = '';
  private viewportStamp = '';
  private geometry: RotatedAtlas | null = null;

  draw(
    target: CanvasRenderingContext2D,
    camera: MapCamera,
    atlas: FogAtlas,
    bands: Readonly<Record<Band, boolean>>,
    width: number,
    height: number
  ): void {
    if (width <= 0 || height <= 0) return;
    const orientation = camera.getOrientation();
    const stamp = [orientation.yaw, bands.green, bands.yellow, bands.red].join(':');
    if (this.atlas !== atlas || this.rotatedStamp !== stamp) {
      this.geometry = this.compose(atlas, bands, orientation.yaw);
      this.atlas = atlas;
      this.rotatedStamp = stamp;
      this.viewportStamp = '';
    }
    if (!this.geometry) return;
    const center = camera.getCenter();
    const viewStamp = [center.x, center.y, camera.getZoom(), orientation.tilt, width, height].join(
      ':'
    );
    if (this.viewportStamp !== viewStamp) {
      this.project(camera, this.geometry, width, height);
      this.viewportStamp = viewStamp;
    }
    target.drawImage(this.viewport, 0, 0, width, height);
  }

  destroy(): void {
    this.rotated.width = 1;
    this.rotated.height = 1;
    this.viewport.width = 1;
    this.viewport.height = 1;
    this.geometry = null;
    this.atlas = null;
  }

  private compose(
    atlas: FogAtlas,
    bands: Readonly<Record<Band, boolean>>,
    yaw: number
  ): RotatedAtlas | null {
    const length = Math.hypot(atlas.extentWidth, atlas.extentHeight);
    const size = Math.min(1536, Math.max(2, Math.ceil(length / 16)));
    const scale = size / length;
    const center = {
      x: atlas.originX + atlas.extentWidth / 2,
      y: atlas.originY + atlas.extentHeight / 2,
    };
    this.rotated.width = size;
    this.rotated.height = size;
    const ctx = this.rotated.getContext('2d');
    if (!ctx) return null;
    ctx.translate(size / 2, size / 2);
    ctx.scale(scale, scale);
    ctx.rotate(yaw);
    ctx.translate(-center.x, -center.y);
    if (atlas.defaultDanger === 3 && bands.red) drawAmbientClouds(ctx, atlas);
    ctx.globalAlpha = 0.74;
    for (const band of ['yellow', 'green', 'red'] as const) {
      if (!bands[band]) continue;
      ctx.drawImage(
        atlas.layers[band],
        atlas.originX,
        atlas.originY,
        atlas.extentWidth,
        atlas.extentHeight
      );
    }
    return {
      canvas: this.rotated,
      center,
      size,
      scale,
      cosine: Math.cos(yaw),
      sine: Math.sin(yaw),
    };
  }

  private project(camera: MapCamera, atlas: RotatedAtlas, width: number, height: number): void {
    const scale = Math.min(1, Math.sqrt((2 * 1024 * 1024) / (width * height)));
    const pixelWidth = Math.max(1, Math.ceil(width * scale));
    const pixelHeight = Math.max(1, Math.ceil(height * scale));
    if (this.viewport.width !== pixelWidth) this.viewport.width = pixelWidth;
    if (this.viewport.height !== pixelHeight) this.viewport.height = pixelHeight;
    const ctx = this.viewport.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const source = (x: number, y: number) =>
      atlasPoint(atlas, camera.screenToWorld({ x, y }, width, height));
    const rows = Math.max(1, Math.min(96, Math.ceil(height / 16)));
    for (let row = 0; row < rows; row += 1) {
      const top = (row * height) / rows;
      const bottom = ((row + 1) * height) / rows;
      const middle = (top + bottom) / 2;
      const left = source(0, middle).x;
      const right = source(width, middle).x;
      const sy = source(width / 2, top).y;
      const ey = source(width / 2, bottom).y;
      if (right <= left || ey <= sy) continue;
      ctx.drawImage(atlas.canvas, left, sy, right - left, ey - sy, 0, top, width, bottom - top);
    }
  }
}

export function drawStellarDangerFog(
  ctx: CanvasRenderingContext2D,
  camera: MapCamera,
  atlas: FogAtlas,
  bands: Readonly<Record<Band, boolean>>,
  width: number,
  height: number
): void {
  let cache = caches.get(camera);
  if (!cache) {
    cache = new StellarFogProjection();
    caches.set(camera, cache);
  }
  cache.draw(ctx, camera, atlas, bands, width, height);
}

export function releaseStellarDangerFog(camera: MapCamera): void {
  caches.get(camera)?.destroy();
  caches.delete(camera);
}
