/** Reusable, smoothly fading beam textures without hard cone edges. */
interface BeamProfile {
  readonly halfAngle: number;
  readonly softness?: number;
  readonly color?: string;
}

export function smoothLightFade(value: number): number {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

export function beamLightFalloff(distance: number, angle: number, profile: BeamProfile): number {
  const softness = Math.max(0.1, Math.min(1, profile.softness ?? 0.8));
  const edge = Math.abs(angle) / Math.max(0.001, profile.halfAngle);
  const angular = 1 - smoothLightFade((edge - (1 - softness)) / softness);
  const radial = (1 - smoothLightFade(distance)) / (1 + 2 * distance * distance);
  return angular * radial;
}

const textures = new Map<string, HTMLCanvasElement>();
const resolution = 96;

function beamTexture(profile: BeamProfile): HTMLCanvasElement | null {
  const halfAngle = Math.round(profile.halfAngle * 100) / 100;
  const softness = Math.round((profile.softness ?? 0.8) * 20) / 20;
  const color = /^#[0-9a-f]{6}$/i.test(profile.color ?? '') ? profile.color! : '#c3e1ff';
  const key = [halfAngle, softness, color].join(':');
  const existing = textures.get(key);
  if (existing) return existing;
  const canvas = document.createElement('canvas');
  canvas.width = resolution;
  canvas.height = resolution;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const pixels = context.createImageData(resolution, resolution);
  const spread = Math.tan(halfAngle);
  const rgb = Number.parseInt(color.slice(1), 16);
  for (let y = 0; y < resolution; y += 1) {
    for (let x = 0; x < resolution; x += 1) {
      const forward = (x + 0.5) / resolution;
      const side = (((y + 0.5) / resolution) * 2 - 1) * spread;
      const distance = Math.hypot(forward, side);
      const angle = Math.atan2(side, forward);
      const value = beamLightFalloff(distance, angle, { halfAngle, softness });
      const i = (y * resolution + x) * 4;
      pixels.data[i] = (rgb >> 16) & 255;
      pixels.data[i + 1] = (rgb >> 8) & 255;
      pixels.data[i + 2] = rgb & 255;
      pixels.data[i + 3] = Math.round(255 * value);
    }
  }
  context.putImageData(pixels, 0, 0);
  if (textures.size >= 32) {
    const oldest = textures.keys().next().value;
    if (oldest !== undefined) textures.delete(oldest);
  }
  textures.set(key, canvas);
  return canvas;
}

export function paintSoftBeam(
  context: CanvasRenderingContext2D,
  profile: BeamProfile,
  x: number,
  y: number,
  angle: number,
  range: number,
  alpha: number
): void {
  if (range < 2 || alpha <= 0) return;
  const texture = beamTexture(profile);
  if (!texture) return;
  const spread = Math.tan(profile.halfAngle) * range;
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  context.globalAlpha *= Math.min(1, alpha);
  context.drawImage(texture, 0, -spread, range, spread * 2);
  context.restore();
}
