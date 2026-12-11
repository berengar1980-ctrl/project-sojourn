import { impactContact, type CombatContactPose } from '../../core/combat-contact-anchor';
import type { StrategicCombatSide } from '../../systems/combat/strategic-combat-service';
import type { VisibleCombatImpact, Point } from './strategic-combat-renderer-types';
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
