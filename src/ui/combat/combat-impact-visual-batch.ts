import { impactContact, type CombatContactPose } from '../../core/combat-contact-anchor';
import type {
  CombatImpactSnapshot,
  StrategicCombatSide,
} from '../../systems/combat/strategic-combat-service';
import type { VisibleCombatImpact, Point } from './strategic-combat-renderer-types';
import { isLab04Family } from './combat-weapon-lab04-primitives';
import { drawVisionWeaponImpact } from './combat-weapon-vision-renderer';
import { weaponImpactView, clamp01 } from './strategic-combat-renderer-math';
import { drawMineDetonation } from './combat-mine-detonation-visual';
import { drawStrategicHullImpact } from './strategic-hull-impact-effect';

/** Draw only still-visible physical impact events, independently of game time. */
export function drawCombatImpactBatch(
  context: CanvasRenderingContext2D,
  impacts: readonly VisibleCombatImpact[],
  elapsedSeconds: number,
  screen: (position: Point) => Point,
  shipHeight: (side: StrategicCombatSide) => number,
  targetCenter?: (side: StrategicCombatSide) => Point,
  targetPose?: (side: StrategicCombatSide) => CombatContactPose
): void {
  for (const visible of impacts) {
    const impact = visible.impact;
    const age = elapsedSeconds - visible.startedAt;
    if (age < 0 || (!impact.mineBlast && impact.layer === 'hull' && !(impact.damage > 0))) continue;
    if (impact.mineBlast) {
      // Detonations stay at their world-space origin as the ship flies away.
      const point = screen(impact.position);
      const axis = screen({
        x: impact.position.x + Math.cos(impact.mineBlast.heading),
        y: impact.position.y + Math.sin(impact.mineBlast.heading),
      });
      const scale = Math.hypot(axis.x - point.x, axis.y - point.y);
      drawMineDetonation(
        context,
        point,
        impact.mineBlast,
        age,
        scale,
        Math.atan2(axis.y - point.y, axis.x - point.x),
        impact.serial
      );
      continue;
    }
    const point = screen(impactContact(impact, targetPose?.(impact.target)));
    if (drawSelectedContact(context, impact, point, age, shipHeight, targetCenter)) continue;
    if (age < 0.24 && (impact.layer === 'shield' || impact.layer === 'hull')) {
      drawContactFlash(
        context,
        point,
        impact.layer,
        age / 0.24,
        shipHeight(impact.target),
        impact.serial
      );
    }
    if (impact.weaponFamily && impact.layer !== 'miss') {
      const view = weaponImpactView(
        shipHeight(impact.target),
        impact.weaponFamily,
        impact.layer === 'shield'
      );
      if (!(view.scale > 0)) continue;
      context.save();
      context.beginPath();
      context.arc(point.x, point.y, view.radius, 0, Math.PI * 2);
      context.clip();
      context.translate(point.x, point.y);
      context.scale(view.scale, view.scale);
      if (targetCenter && impact.layer !== 'obstacle') {
        const center = targetCenter(impact.target);
        context.rotate(Math.atan2(center.y - point.y, center.x - point.x));
      }
      drawVisionWeaponImpact(
        context,
        impact.weaponFamily,
        { x: 0, y: 0 },
        age,
        impact.serial,
        impact.layer === 'shield'
      );
      context.restore();
    } else {
      drawStrategicHullImpact(context, impact, clamp01(age / 0.7), point);
    }
  }
}

/** The six new effects have their own bounded, screen-space contact geometry. */
function drawSelectedContact(
  context: CanvasRenderingContext2D,
  impact: CombatImpactSnapshot,
  point: Point,
  age: number,
  shipHeight: (side: StrategicCombatSide) => number,
  targetCenter?: (side: StrategicCombatSide) => Point
): boolean {
  if (!impact.weaponFamily || !isLab04Family(impact.weaponFamily) || impact.layer === 'miss')
    return false;
  const center = impact.layer !== 'obstacle' ? targetCenter?.(impact.target) : undefined;
  drawVisionWeaponImpact(
    context,
    impact.weaponFamily,
    point,
    age,
    impact.serial,
    impact.layer === 'shield',
    shipHeight(impact.target),
    center ? Math.atan2(center.y - point.y, center.x - point.x) : 0
  );
  return true;
}

/** A coherent shield ripple or a short incandescent spray of hull fragments. */
export function drawContactFlash(
  ctx: CanvasRenderingContext2D,
  point: Point,
  layer: 'shield' | 'hull',
  phase: number,
  height: number,
  serial: number
): void {
  if (height < 10 || phase < 0 || phase >= 1) return;
  const radius = Math.min(34, height * 0.42);
  ctx.save();
  ctx.globalAlpha = (1 - phase) ** 2;
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = layer === 'shield' ? '#89ebff' : '#ffb55e';
  ctx.beginPath();
  if (layer === 'shield') ctx.arc(point.x, point.y, radius * (0.22 + phase), 0, Math.PI * 2);
  else
    for (let i = 0; i < 5; i++) {
      const angle = serial + i * 2.4;
      const length = radius * (0.5 + i * 0.2);
      const dx = Math.cos(angle) * length,
        dy = Math.sin(angle) * length;
      ctx.moveTo(point.x + dx * phase, point.y + dy * phase);
      ctx.lineTo(point.x + dx * (phase + 0.23), point.y + dy * (phase + 0.23));
    }
  ctx.stroke();
  ctx.restore();
}
