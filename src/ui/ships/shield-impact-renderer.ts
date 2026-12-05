import type { ShieldImpactEffect } from '../../core/shield-types';
import type { ShipHardpoints } from '../../core/ship-types';
import type { ScreenPoint } from '../map/map-camera';
import { projectShieldGeometry, type ShipScreenGeometry } from './ship-hardpoint-projector';

interface ShieldEllipse {
  readonly center: ScreenPoint;
  readonly radiusX: number;
  readonly radiusY: number;
  readonly angle: number;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/** Shared visual scale. A radius of two spans the entire unit shield from its rim. */
export function shieldFlashProfile(impact: Pick<ShieldImpactEffect, 'source' | 'strength'>) {
  const strength = clamp01(impact.strength);
  const collision = impact.source === 'ship';
  return {
    radius: collision ? 0.3 + 2.05 * strength : 0.22 + 1.38 * strength ** 1.4,
    arc: Math.PI * (collision ? 0.08 + 0.86 * strength : 0.06 + 0.48 * strength ** 1.2),
    alpha: 0.16 + 0.54 * strength,
    branches: Math.round(2 + (collision ? 14 : 9) * strength),
    flash: collision ? strength ** 2 : 0,
    strength,
  };
}

function irregularity(seed: number, index: number): number {
  return (
    Math.sin(seed * 1.713 + index * 2.417) * 0.075 + Math.sin(seed * 0.731 + index * 5.113) * 0.035
  );
}

export class ShieldImpactRenderer {
  draw(
    context: CanvasRenderingContext2D,
    impacts: readonly ShieldImpactEffect[],
    hardpoints: ShipHardpoints,
    geometry: ShipScreenGeometry
  ): void {
    if (impacts.length === 0) return;
    const shield = projectShieldGeometry(hardpoints.shield, hardpoints, geometry);
    if (shield.radiusX <= 0 || shield.radiusY <= 0) return;
    for (const impact of impacts) {
      const progress = clamp01(impact.ageSeconds / Math.max(0.001, impact.lifetimeSeconds));
      if (progress >= 1) continue;
      this.drawSurfaceImpact(context, shield, impact, progress);
    }
  }

  private drawSurfaceImpact(
    context: CanvasRenderingContext2D,
    shield: ShieldEllipse,
    impact: ShieldImpactEffect,
    progress: number
  ): void {
    const profile = shieldFlashProfile(impact);
    const angle = Math.atan2(impact.surfaceAnchor.y, impact.surfaceAnchor.x);
    const point = impact.surfaceAnchor;
    const fade = (1 - progress) ** 1.65;
    const growth = 1 - (1 - clamp01(progress / 0.38)) ** 2.5;
    const radius = profile.radius * (0.58 + 0.42 * growth);
    const arc = profile.arc * (0.68 + 0.32 * growth);
    const minimumRadius = Math.min(shield.radiusX, shield.radiusY);
    const pixel = 1 / Math.max(1, minimumRadius);

    context.save();
    context.translate(shield.center.x, shield.center.y);
    context.rotate(shield.angle);
    context.scale(shield.radiusX, shield.radiusY);
    context.beginPath();
    context.arc(0, 0, 1, 0, Math.PI * 2);
    context.clip();

    // Strong collisions excite the whole surface, not just the contact spot.
    if (profile.flash > 0) {
      context.fillStyle = `rgba(99, 202, 255, ${profile.flash * fade * 0.34})`;
      context.fillRect(-1, -1, 2, 2);
    }
    this.drawEnergyPatch(context, point, radius, profile.alpha * fade, progress, impact.id);

    this.drawLightning(context, impact, point, angle, radius, arc, pixel, progress);
    this.drawCore(context, point, profile.strength, radius, fade);
    context.restore();

    // Draw the excited section of the rim outside the clipped surface pass.
    context.save();
    context.translate(shield.center.x, shield.center.y);
    context.rotate(shield.angle);
    context.beginPath();
    context.ellipse(0, 0, shield.radiusX, shield.radiusY, 0, angle - arc, angle + arc);
    context.strokeStyle = `rgba(164, 232, 255, ${fade * (0.35 + profile.strength * 0.6)})`;
    context.lineWidth = Math.max(0.5, minimumRadius * (0.012 + profile.strength * 0.025));
    context.shadowColor = '#7bd5ff';
    context.shadowBlur = Math.min(20, minimumRadius * 0.22 * profile.strength);
    context.stroke();
    context.restore();
  }

  private drawEnergyPatch(
    context: CanvasRenderingContext2D,
    point: ScreenPoint,
    radius: number,
    alpha: number,
    progress: number,
    seed: number
  ): void {
    context.save();
    this.traceIrregularPatch(context, point, radius, seed);
    context.clip();
    const gradient = context.createRadialGradient(point.x, point.y, 0, point.x, point.y, radius);
    const clearRadius = clamp01((progress - 0.48) / 0.52) * 0.82;
    if (clearRadius > 0) {
      gradient.addColorStop(0, 'rgba(225, 251, 255, 0)');
      gradient.addColorStop(clearRadius, 'rgba(122, 220, 255, 0)');
      gradient.addColorStop(clearRadius + 0.09, `rgba(122, 220, 255, ${alpha})`);
    } else {
      gradient.addColorStop(0, `rgba(225, 251, 255, ${alpha})`);
      gradient.addColorStop(0.34, `rgba(122, 220, 255, ${alpha * 0.84})`);
      gradient.addColorStop(0.78, `rgba(57, 153, 255, ${alpha * 0.38})`);
    }
    gradient.addColorStop(1, 'rgba(55, 135, 255, 0)');
    context.fillStyle = gradient;
    context.fillRect(-1, -1, 2, 2);
    context.restore();
  }

  private traceIrregularPatch(
    context: CanvasRenderingContext2D,
    point: ScreenPoint,
    radius: number,
    seed: number
  ): void {
    context.beginPath();
    for (let index = 0; index < 32; index += 1) {
      const angle = (index / 32) * Math.PI * 2;
      const extent = radius * (1 + irregularity(seed, index));
      const x = point.x + Math.cos(angle) * extent;
      const y = point.y + Math.sin(angle) * extent;
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.closePath();
  }

  private drawCore(
    context: CanvasRenderingContext2D,
    point: ScreenPoint,
    strength: number,
    radius: number,
    fade: number
  ): void {
    const coreRadius = Math.min(radius * 0.45, 0.06 + strength * 0.19);
    const gradient = context.createRadialGradient(
      point.x,
      point.y,
      0,
      point.x,
      point.y,
      coreRadius
    );
    gradient.addColorStop(0, `rgba(250, 255, 255, ${fade * (0.65 + strength * 0.35)})`);
    gradient.addColorStop(0.4, `rgba(174, 237, 255, ${fade * 0.62})`);
    gradient.addColorStop(1, 'rgba(68, 151, 255, 0)');
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(point.x, point.y, coreRadius, 0, Math.PI * 2);
    context.fill();
  }

  private drawLightning(
    context: CanvasRenderingContext2D,
    impact: ShieldImpactEffect,
    point: ScreenPoint,
    angle: number,
    radius: number,
    arc: number,
    pixel: number,
    progress: number
  ): void {
    if (progress >= 0.76) return;
    const profile = shieldFlashProfile(impact);
    const fade = (1 - progress / 0.76) ** 1.4;
    context.save();
    context.strokeStyle = `rgba(226, 249, 255, ${fade * (0.35 + profile.strength * 0.6)})`;
    const thinLine = 0.28 + impact.strength * 0.38;
    const scaledLine = Math.max(pixel * thinLine, 0.008 + profile.strength * 0.016);
    context.lineWidth = Math.min(0.07, scaledLine);
    context.shadowColor = '#9fe8ff';
    context.shadowBlur = 1 + profile.strength * 5;

    for (let branch = 0; branch < profile.branches; branch += 1) {
      const side = branch % 2 === 0 ? 1 : -1;
      const fraction = (Math.floor(branch / 2) + 1) / Math.ceil(profile.branches / 2);
      const endAngle = angle + side * arc * (0.25 + 0.75 * fraction);
      const phase = impact.id * 1.73 + branch * 2.31 + Math.floor(progress * 23) * 0.47;
      const end = { x: Math.cos(endAngle), y: Math.sin(endAngle) };
      const reach = Math.min(1, radius * (0.4 + fraction * 0.6));
      const target = { x: end.x * (1 - 0.22 * reach), y: end.y * (1 - 0.22 * reach) };
      context.beginPath();
      context.moveTo(point.x, point.y);
      for (let segment = 1; segment <= 9; segment += 1) {
        const t = segment / 9;
        const bend = Math.sin(Math.PI * t);
        const zig = irregularity(phase, segment) * reach * bend;
        const x = point.x + (target.x - point.x) * t + Math.cos(endAngle) * zig;
        const y = point.y + (target.y - point.y) * t + Math.sin(endAngle) * zig;
        context.lineTo(x, y);
      }
      context.stroke();
      if (profile.strength > 0.55 && branch % 2 === 0) {
        context.beginPath();
        context.moveTo(target.x, target.y);
        context.lineTo(end.x * 0.96, end.y * 0.96);
        context.stroke();
      }
    }
    context.restore();
  }
}
