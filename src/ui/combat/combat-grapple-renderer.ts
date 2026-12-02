import { drawCombatTractorLink } from './combat-tractor-visual';
import type { StrategicCombatSnapshot } from '../../systems/combat/strategic-combat-types';
import { drawGrappleHook, drawTetherLine } from '../ships/tether-visual';

interface Point {
  readonly x: number;
  readonly y: number;
}

export function drawCombatGrapple(
  context: CanvasRenderingContext2D,
  model: StrategicCombatSnapshot,
  sourceAnchor: (side: 'attacker' | 'defender') => Point
): void {
  const grapple = model.grapple;
  if (!grapple || model.winner !== null) return;
  const origin = sourceAnchor(grapple.owner);
  const targetSide = grapple.owner === 'attacker' ? 'defender' : 'attacker';
  const destination = sourceAnchor(targetSide);
  const progress = grapple.resolved ? 1 : Math.min(1, grapple.elapsed / 0.65);
  const tip = {
    x: origin.x + (destination.x - origin.x) * progress,
    y: origin.y + (destination.y - origin.y) * progress,
  };
  context.save();
  drawTetherLine(context, origin, tip, {
    strokeStyle: grapple.success ? '#697379' : '#535c62',
    lineWidth: grapple.tension > 0 ? 2.6 : 2,
  });
  if (grapple.resolved && grapple.tractorAssisted) {
    drawCombatTractorLink(context, origin, destination, model.elapsedSeconds, 'pull', 0.75);
  }
  drawGrappleHook(
    context,
    tip,
    Math.atan2(destination.y - origin.y, destination.x - origin.x),
    grapple.success ? '#adb5b9' : '#8d969b'
  );
  if (!grapple.success && grapple.elapsed > 0.65) {
    const bounce = Math.min(1, (grapple.elapsed - 0.65) / 0.45);
    context.globalAlpha = 1 - bounce;
    context.strokeStyle = '#ffc88b';
    context.beginPath();
    context.arc(tip.x, tip.y, bounce * 22, 0, Math.PI * 2);
    context.stroke();
  }
  context.restore();
}
