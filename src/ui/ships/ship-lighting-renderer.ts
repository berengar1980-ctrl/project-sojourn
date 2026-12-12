import {
  shipBucketDirection,
  shipLightBucket,
  type ShipLightingCache,
} from './ship-lighting-cache';
import { HullReflectionRenderer, type HullReflection } from './ship-hull-reflection';
import { detailLightingActive } from '../space/detail-space-lighting';
import { canvasBrightness, shadeOwnedRaster } from '../space/canvas-brightness';

export interface ShipLightVector {
  readonly x: number;
  readonly y: number;
}

interface LitShipDrawOptions {
  readonly image: HTMLImageElement;
  readonly width: number;
  readonly height: number;
  readonly angle: number;
  readonly light: ShipLightVector;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly directionalStrength?: number;
  readonly hullDepth?: number;
  readonly cache?: ShipLightingCache | undefined;
  readonly reflections?: readonly HullReflection[];
}

function normalize(light: ShipLightVector): ShipLightVector {
  const length = Math.hypot(light.x, light.y) || 1;
  return { x: light.x / length, y: light.y / length };
}

function toShipLocal(light: ShipLightVector, angle: number): ShipLightVector {
  const cosine = Math.cos(-angle);
  const sine = Math.sin(-angle);
  return {
    x: light.x * cosine - light.y * sine,
    y: light.x * sine + light.y * cosine,
  };
}

/** Bound temporary raster dimensions without changing the displayed hull geometry. */
const MAX_LIGHTING_RASTER_EDGE = 1024;

export function shipLightingRasterSize(width: number, height: number, renderScale: number) {
  const w = width * renderScale;
  const h = height * renderScale;
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  const scale = Math.min(1, MAX_LIGHTING_RASTER_EDGE / Math.max(w, h));
  return {
    pixelWidth: Math.max(1, Math.ceil(w * scale)),
    pixelHeight: Math.max(1, Math.ceil(h * scale)),
  };
}

export class ShipLightingRenderer {
  private readonly canvas = document.createElement('canvas');
  private readonly context: CanvasRenderingContext2D;
  private reflections: HullReflectionRenderer | null = null;

  constructor() {
    const context = this.canvas.getContext('2d');
    if (!context) throw new Error('Ship lighting canvas unavailable.');
    this.context = context;
  }

  draw(context: CanvasRenderingContext2D, options: LitShipDrawOptions): void {
    const transform = context.getTransform();
    const renderScale = Math.max(1, Math.hypot(transform.a, transform.b));
    const size = shipLightingRasterSize(options.width, options.height, renderScale);
    if (!size) return;
    const { pixelWidth, pixelHeight } = size;
    const raster = this.litRaster(options, pixelWidth, pixelHeight);

    context.save();
    context.globalAlpha = 0.97;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    const bodyFilter = context.filter;
    this.drawHullDepth(context, options, raster);
    context.filter = 'none';
    if (detailLightingActive(context)) {
      const brightness = canvasBrightness(bodyFilter);
      if (brightness !== null && raster === this.canvas) {
        shadeOwnedRaster(this.context, pixelWidth, pixelHeight, brightness);
      } else {
        context.filter = bodyFilter || 'none';
      }
    }
    context.drawImage(raster, options.offsetX, options.offsetY, options.width, options.height);
    if (options.reflections?.length) {
      this.reflections ??= new HullReflectionRenderer();
      this.reflections.draw(
        context,
        options.image,
        options.reflections,
        options.offsetX,
        options.offsetY,
        options.width,
        options.height,
        pixelWidth,
        pixelHeight
      );
    }
    context.restore();
  }

  destroy(): void {
    this.reflections?.destroy();
    this.reflections = null;
    this.canvas.width = 0;
    this.canvas.height = 0;
  }

  private litRaster(
    options: LitShipDrawOptions,
    pixelWidth: number,
    pixelHeight: number
  ): HTMLCanvasElement {
    const worldLight = normalize(options.light);
    const localLight = toShipLocal(worldLight, options.angle);
    const strength = options.directionalStrength ?? 1;
    const cache = options.cache;
    if (!cache) {
      this.paintRaster(options.image, pixelWidth, pixelHeight, localLight, strength);
      return this.canvas;
    }
    const bucket = shipLightBucket(localLight.x, localLight.y);
    const source = options.image.currentSrc || options.image.src;
    const key = [source, pixelWidth, pixelHeight, bucket, strength].join(':');
    const cached = cache.get(key);
    if (cached) return cached;
    this.paintRaster(options.image, pixelWidth, pixelHeight, shipBucketDirection(bucket), strength);
    return cache.store(key, this.canvas);
  }

  private paintRaster(
    image: HTMLImageElement,
    pixelWidth: number,
    pixelHeight: number,
    localLight: ShipLightVector,
    strength: number
  ): void {
    this.resize(pixelWidth, pixelHeight);
    const offscreen = this.context;
    offscreen.clearRect(0, 0, pixelWidth, pixelHeight);
    offscreen.globalCompositeOperation = 'source-over';
    offscreen.imageSmoothingEnabled = true;
    offscreen.imageSmoothingQuality = 'high';
    offscreen.drawImage(image, 0, 0, pixelWidth, pixelHeight);
    this.applyDirectionalLight(pixelWidth, pixelHeight, localLight, strength);
  }

  /** A thin silhouette extrusion, with the original sprite and hardpoint plane fixed. */
  private drawHullDepth(
    context: CanvasRenderingContext2D,
    options: LitShipDrawOptions,
    raster = this.canvas
  ): void {
    const depth = options.hullDepth ?? 0;
    if (depth < 0.5) return;
    const dx = Math.sin(options.angle) * depth;
    const dy = Math.cos(options.angle) * depth;
    const layers = Math.min(8, Math.ceil(depth));
    context.save();
    context.filter = 'brightness(0.42)';
    for (let layer = layers; layer > 0; layer -= 1) {
      const fraction = layer / layers;
      context.drawImage(
        raster,
        options.offsetX + dx * fraction,
        options.offsetY + dy * fraction,
        options.width,
        options.height
      );
    }
    context.restore();
  }

  private resize(width: number, height: number): void {
    if (this.canvas.width === width && this.canvas.height === height) return;
    this.canvas.width = width;
    this.canvas.height = height;
  }

  private applyDirectionalLight(
    width: number,
    height: number,
    light: ShipLightVector,
    directionalStrength: number
  ): void {
    const context = this.context;
    const halfWidth = width * 0.5;
    const halfHeight = height * 0.5;
    const reach = Math.max(width, height) * 0.65;
    const gradient = context.createLinearGradient(
      halfWidth + light.x * reach,
      halfHeight + light.y * reach,
      halfWidth - light.x * reach,
      halfHeight - light.y * reach
    );

    const strength = Math.max(0, Math.min(2.5, directionalStrength));
    const alpha = (base: number): number => Math.min(0.92, base * strength);

    gradient.addColorStop(0, `rgba(255,255,238,${alpha(0.11)})`);
    gradient.addColorStop(0.32, `rgba(255,255,255,${alpha(0.03)})`);
    gradient.addColorStop(0.5, `rgba(0,0,0,${alpha(0.045)})`);
    gradient.addColorStop(0.72, `rgba(0,0,0,${alpha(0.18)})`);
    gradient.addColorStop(1, `rgba(0,0,0,${alpha(0.34)})`);

    context.globalCompositeOperation = 'source-atop';
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = 'source-over';
  }
}
