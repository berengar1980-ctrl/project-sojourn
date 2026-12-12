import type { WorldPoint } from '../../core/world-types';
import { projectSpaceOffset, type SpaceViewOrientation } from './space-view-projection';

interface BackgroundStar {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly alpha: number;
}

interface NebulaLobe {
  readonly offsetX: number;
  readonly offsetY: number;
  readonly radius: number;
  readonly alpha: number;
}

interface NebulaCloud {
  readonly x: number;
  readonly y: number;
  readonly driftX: number;
  readonly driftY: number;
  readonly warm: boolean;
  readonly sprite: HTMLCanvasElement;
  readonly spriteLeft: number;
  readonly spriteTop: number;
}

export interface SpaceBackgroundView {
  readonly width: number;
  readonly height: number;
  readonly cameraCenter: WorldPoint;
  readonly cameraZoom: number;
  readonly timeSeconds: number;
  readonly orientation?: SpaceViewOrientation;
  readonly spatialStars?: boolean;
}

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

function wrap(value: number, extent: number): number {
  if (extent <= 0) return 0;
  return ((value % extent) + extent) % extent;
}

/** Preserve the existing parallax layers, projecting their camera offset in tilted views. */
function parallaxOffset(view: SpaceBackgroundView, factor: number): WorldPoint {
  const x = -view.cameraCenter.x * view.cameraZoom * factor;
  const y = -view.cameraCenter.y * view.cameraZoom * factor;
  if (!view.orientation) return { x, y };
  return projectSpaceOffset(x, y, 0, view.orientation);
}

export class SpaceBackgroundRenderer {
  private readonly farStars: readonly BackgroundStar[];
  private readonly midStars: readonly BackgroundStar[];
  private readonly nearStars: readonly BackgroundStar[];
  private readonly nebulae: readonly NebulaCloud[];

  constructor(
    private readonly context: CanvasRenderingContext2D,
    seed: number
  ) {
    const random = createRandom(seed);
    this.farStars = this.createStars(random, 170, 0.35, 0.9, 0.24, 0.72);
    this.midStars = this.createStars(random, 110, 0.8, 1.8, 0.42, 0.9);
    this.nearStars = this.createStars(random, 48, 1.1, 2.4, 0.52, 0.96);
    this.nebulae = this.createNebulae(random);
  }

  destroy(): void {
    for (const cloud of this.nebulae) {
      cloud.sprite.width = 0;
      cloud.sprite.height = 0;
    }
  }

  draw(view: SpaceBackgroundView): void {
    this.drawBase(view.width, view.height);
    this.drawMilkyWay(view);
    this.drawNebulae(view);
    if (!view.spatialStars) {
      this.drawStars(this.farStars, view, 0.13);
      this.drawStars(this.midStars, view, 0.36);
      this.drawStars(this.nearStars, view, 0.62);
    }
  }

  private createStars(
    random: () => number,
    count: number,
    minimumSize: number,
    maximumSize: number,
    minimumAlpha: number,
    maximumAlpha: number
  ): readonly BackgroundStar[] {
    const stars: BackgroundStar[] = [];
    for (let index = 0; index < count; index += 1) {
      stars.push({
        x: random(),
        y: random(),
        size: minimumSize + random() * (maximumSize - minimumSize),
        alpha: minimumAlpha + random() * (maximumAlpha - minimumAlpha),
      });
    }
    return stars;
  }

  private createNebulae(random: () => number): readonly NebulaCloud[] {
    const result: NebulaCloud[] = [];
    for (let cloudIndex = 0; cloudIndex < 5; cloudIndex += 1) {
      const lobes: NebulaLobe[] = [];
      const lobeCount = 8 + Math.floor(random() * 6);
      const baseRadius = 110 + random() * 170;

      for (let lobeIndex = 0; lobeIndex < lobeCount; lobeIndex += 1) {
        const angle = random() * Math.PI * 2;
        const spread = baseRadius * (0.18 + random() * 0.72);
        lobes.push({
          offsetX: Math.cos(angle) * spread,
          offsetY: Math.sin(angle) * spread * 0.58,
          radius: baseRadius * (0.36 + random() * 0.48),
          alpha: 0.035 + random() * 0.045,
        });
      }

      const x = random();
      const y = random();
      const driftX = -3 + random() * 6;
      const driftY = -1.4 + random() * 2.8;
      const warm = cloudIndex % 2 === 0;
      const spriteLeft = Math.floor(Math.min(...lobes.map((lobe) => lobe.offsetX - lobe.radius)));
      const spriteTop = Math.floor(Math.min(...lobes.map((lobe) => lobe.offsetY - lobe.radius)));
      const right = Math.ceil(Math.max(...lobes.map((lobe) => lobe.offsetX + lobe.radius)));
      const bottom = Math.ceil(Math.max(...lobes.map((lobe) => lobe.offsetY + lobe.radius)));

      // Cache expensive per-lobe gradients once instead of recreating them each draw.
      const sprite = document.createElement('canvas');
      sprite.width = right - spriteLeft;
      sprite.height = bottom - spriteTop;
      const spriteContext = sprite.getContext('2d');
      if (!spriteContext) throw new Error('Nebula sprite canvas unavailable.');
      spriteContext.globalCompositeOperation = 'screen';
      for (const lobe of lobes) {
        this.drawNebulaLobe(
          spriteContext,
          lobe.offsetX - spriteLeft,
          lobe.offsetY - spriteTop,
          lobe,
          warm
        );
      }

      result.push({ x, y, driftX, driftY, warm, sprite, spriteLeft, spriteTop });
    }
    return result;
  }

  private drawBase(width: number, height: number): void {
    const gradient = this.context.createRadialGradient(
      width * 0.5,
      height * 0.46,
      24,
      width * 0.5,
      height * 0.46,
      Math.max(width, height) * 0.82
    );
    gradient.addColorStop(0, '#09111a');
    gradient.addColorStop(0.55, '#050910');
    gradient.addColorStop(1, '#010204');
    this.context.fillStyle = gradient;
    this.context.fillRect(0, 0, width, height);
  }

  private drawStars(
    stars: readonly BackgroundStar[],
    view: SpaceBackgroundView,
    parallax: number
  ): void {
    const spanX = view.width + 180;
    const spanY = view.height + 180;
    const { x: offsetX, y: offsetY } = parallaxOffset(view, parallax);

    for (const star of stars) {
      const x = wrap(star.x * spanX + offsetX, spanX) - 90;
      const y = wrap(star.y * spanY + offsetY, spanY) - 90;
      this.context.fillStyle = 'rgba(224, 235, 250, ' + star.alpha + ')';
      this.context.fillRect(x, y, star.size, star.size);
    }
  }

  private drawMilkyWay(view: SpaceBackgroundView): void {
    const { x: offsetX, y: offsetY } = parallaxOffset(view, 0.09);

    this.context.save();
    this.context.translate(view.width * 0.54 + offsetX, view.height * 0.5 + offsetY);
    this.context.rotate(-0.32 + (view.orientation?.yaw ?? 0));

    const bandWidth = Math.max(view.width, view.height) * 1.9;
    const bandHeight = Math.max(220, view.height * 0.42);
    const gradient = this.context.createLinearGradient(0, -bandHeight / 2, 0, bandHeight / 2);
    gradient.addColorStop(0, 'rgba(90, 106, 124, 0)');
    gradient.addColorStop(0.22, 'rgba(104, 123, 148, 0.055)');
    gradient.addColorStop(0.44, 'rgba(177, 164, 145, 0.105)');
    gradient.addColorStop(0.58, 'rgba(126, 136, 158, 0.09)');
    gradient.addColorStop(0.78, 'rgba(74, 101, 132, 0.05)');
    gradient.addColorStop(1, 'rgba(72, 86, 104, 0)');
    this.context.fillStyle = gradient;
    this.context.fillRect(-bandWidth / 2, -bandHeight / 2, bandWidth, bandHeight);

    this.context.restore();
  }

  private drawNebulae(view: SpaceBackgroundView): void {
    const parallax = 0.24;
    const { x: offsetX, y: offsetY } = parallaxOffset(view, parallax);
    const spanX = view.width + 700;
    const spanY = view.height + 560;

    this.context.save();
    this.context.globalCompositeOperation = 'screen';

    for (const cloud of this.nebulae) {
      const centerX =
        wrap(cloud.x * spanX + offsetX + cloud.driftX * view.timeSeconds, spanX) - 350;
      const centerY =
        wrap(cloud.y * spanY + offsetY + cloud.driftY * view.timeSeconds, spanY) - 280;

      this.context.drawImage(cloud.sprite, centerX + cloud.spriteLeft, centerY + cloud.spriteTop);
    }

    this.context.restore();
  }

  private drawNebulaLobe(
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    lobe: NebulaLobe,
    warm: boolean
  ): void {
    const gradient = context.createRadialGradient(
      x - lobe.radius * 0.18,
      y - lobe.radius * 0.12,
      lobe.radius * 0.04,
      x,
      y,
      lobe.radius
    );

    if (warm) {
      gradient.addColorStop(0, 'rgba(132, 103, 122, ' + lobe.alpha + ')');
      gradient.addColorStop(0.42, 'rgba(94, 75, 103, ' + lobe.alpha * 0.7 + ')');
      gradient.addColorStop(1, 'rgba(37, 28, 45, 0)');
    } else {
      gradient.addColorStop(0, 'rgba(76, 116, 151, ' + lobe.alpha + ')');
      gradient.addColorStop(0.42, 'rgba(55, 84, 122, ' + lobe.alpha * 0.68 + ')');
      gradient.addColorStop(1, 'rgba(24, 38, 55, 0)');
    }

    context.fillStyle = gradient;
    context.beginPath();
    context.arc(x, y, lobe.radius, 0, Math.PI * 2);
    context.fill();
  }
}
