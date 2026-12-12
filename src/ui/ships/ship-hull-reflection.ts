import type { ShipHardpoint, ShipHardpoints } from '../../core/ship-types';
import type { ShipScreenGeometry } from './ship-hardpoint-projector';

/** Asset-relative positions keep the reflection attached through camera zoom and rotation. */
export interface HullReflection {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly reach: number;
  readonly strength: number;
}

export function hardpointHullReflection(
  source: ShipHardpoints,
  point: ShipHardpoint,
  reach: number,
  strength: number
): HullReflection {
  return {
    id: point.id,
    x: point.x / source.sourceWidth,
    y: point.y / source.sourceHeight,
    reach,
    strength: Math.max(0, Math.min(1, strength)),
  };
}

/** Only the reflected light decays; neither physical thrust nor exhaust timing is changed. */
export class HullReflectionAfterglow {
  private lights: readonly HullReflection[] = [];
  private lastTime = -Infinity;

  reset(): void {
    this.lights = [];
    this.lastTime = -Infinity;
  }

  update(lights: readonly HullReflection[], time: number): readonly HullReflection[] {
    const dt = time - this.lastTime;
    const decay = dt >= 0 && dt < 0.5 ? Math.exp(-dt / 0.065) : 0;
    const active = new Set(lights.map((light) => light.id));
    const fading = this.lights
      .filter((light) => !active.has(light.id))
      .map((light) => ({ ...light, strength: light.strength * decay }))
      .filter((light) => light.strength > 0.015);
    this.lights = [...lights, ...fading];
    this.lastTime = time;
    return this.lights;
  }
}

const hullLights = new WeakMap<ShipScreenGeometry, readonly HullReflection[]>();

export function setThrusterHullReflections(
  geometry: ShipScreenGeometry,
  lights: readonly HullReflection[]
): void {
  hullLights.set(geometry, lights);
}

export function thrusterHullReflections(geometry: ShipScreenGeometry): readonly HullReflection[] {
  return hullLights.get(geometry) ?? [];
}

/** Reuse one temporary raster. Source-in preserves texture and masks out transparent pixels. */
export class HullReflectionRenderer {
  private readonly canvas = document.createElement('canvas');

  draw(
    context: CanvasRenderingContext2D,
    image: HTMLImageElement,
    reflections: readonly HullReflection[],
    x: number,
    y: number,
    width: number,
    height: number,
    pixelWidth: number,
    pixelHeight: number
  ): void {
    if (!reflections.length) return;
    if (this.canvas.width !== pixelWidth) this.canvas.width = pixelWidth;
    if (this.canvas.height !== pixelHeight) this.canvas.height = pixelHeight;
    const mask = this.canvas.getContext('2d');
    if (!mask) return;
    mask.clearRect(0, 0, pixelWidth, pixelHeight);
    mask.globalCompositeOperation = 'source-over';
    for (const light of reflections) {
      this.paintLight(mask, light, pixelWidth, pixelHeight);
    }
    mask.globalCompositeOperation = 'source-in';
    mask.drawImage(image, 0, 0, pixelWidth, pixelHeight);
    mask.globalCompositeOperation = 'source-atop';
    mask.fillStyle = 'rgba(125, 190, 255, 0.18)';
    mask.fillRect(0, 0, pixelWidth, pixelHeight);
    mask.globalCompositeOperation = 'source-over';

    context.save();
    context.filter = 'none';
    context.globalCompositeOperation = 'screen';
    context.drawImage(this.canvas, x, y, width, height);
    context.restore();
  }

  destroy(): void {
    this.canvas.width = 0;
    this.canvas.height = 0;
  }

  private paintLight(
    context: CanvasRenderingContext2D,
    light: HullReflection,
    width: number,
    height: number
  ): void {
    if (light.reach <= 0 || light.strength <= 0) return;
    const x = light.x * width;
    const y = light.y * height;
    const radius = Math.max(1, light.reach * width);
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, `rgba(255,255,255,${light.strength})`);
    gradient.addColorStop(0.25, `rgba(255,255,255,${light.strength * 0.73})`);
    gradient.addColorStop(0.65, `rgba(255,255,255,${light.strength * 0.22})`);
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = gradient;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
}
