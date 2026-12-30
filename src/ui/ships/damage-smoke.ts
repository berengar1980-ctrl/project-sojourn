import { getWispSprites, type wispVisibility } from '../space/wisp-textures';
import type { WorldPoint } from '../../core/world-types';

/** Ballistic vent gas inherits the hull's velocity at emission; it does not
 * follow the hull, acquire atmospheric lift, or slow down in vacuum. */
export function smokeVentVelocity(
  velocity: WorldPoint,
  outward: number,
  strength: number,
  random: () => number
): WorldPoint {
  const bearing = outward + (random() - 0.5) * 1.6;
  const speed = (4 + random() * 9) * (0.7 + strength * 0.6);
  return {
    x: velocity.x + Math.cos(bearing) * speed,
    y: velocity.y + Math.sin(bearing) * speed,
  };
}

export function damageSmokeAppearance(progress: number, size: number, seed: number) {
  const age = Math.max(0, Math.min(1, progress));
  const radius = size * (0.85 + age * 2.8);
  return {
    radius,
    opacity: Math.min(1, age * 8) * (1 - age) ** 1.5 * (0.64 + 0.25 * seed),
    stretch: 1 + (1 - age) * 0.6,
    spin: (seed - 0.5) * age * 2.2,
  };
}

/** A single cached, textured wisp per puff. No gradients or noise evaluation
 * per particle/frame; all callers share the same bounded atlas. */
export function paintDamageSmoke(
  ctx: CanvasRenderingContext2D,
  position: WorldPoint,
  size: number,
  progress: number,
  angle: number,
  seed: number,
  visible: ReturnType<typeof wispVisibility>,
  options: {
    readonly kind?: 'smoke' | 'wreck-gas-blue' | 'wreck-gas-green';
    readonly opacityMultiplier?: number;
  } = {}
): void {
  const { radius, opacity, stretch, spin } = damageSmokeAppearance(progress, size, seed);
  if (radius < 0.45 || opacity <= 0) return;
  if (!visible(position, Math.hypot(radius * stretch, radius))) return;
  const sprites = getWispSprites(options.kind ?? 'smoke');
  const sprite = sprites[Math.min(sprites.length - 1, Math.floor(seed * sprites.length))];
  if (!sprite) return;
  ctx.save();
  ctx.translate(position.x, position.y);
  ctx.rotate(angle + spin);
  ctx.globalAlpha *= Math.min(1, opacity * (options.opacityMultiplier ?? 1));
  ctx.drawImage(sprite, -radius * stretch, -radius, radius * 2 * stretch, radius * 2);
  ctx.restore();
}
