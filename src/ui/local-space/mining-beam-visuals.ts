import type { ScreenPoint } from '../map/map-camera';
import { drawWorkBeam } from '../local-operations/work-beam-visual';

/** The same glowing tractor field is used by player ore chunks and NPC mining ships. */
export function drawMiningTractorBeam(
  context: CanvasRenderingContext2D,
  start: ScreenPoint,
  end: ScreenPoint,
  pulse: number
): void {
  drawWorkBeam(context, start, end, {
    glowColor: 'rgba(74, 255, 140, .82)',
    glowStrokeColor: 'rgba(54, 229, 117, ' + (0.12 + pulse * 0.2) + ')',
    glowWidth: 4 + pulse * 3,
    glowBlur: 7 + pulse * 8,
    glowAlpha: 0.12 + pulse * 0.2,
    coreColor: 'rgba(166, 255, 195, ' + (0.42 + pulse * 0.42) + ')',
    coreWidth: 0.9 + pulse * 1.4,
    coreBlur: 2 + pulse * 2,
  });
}

/** The red cutting beam matches the active player mining laser. */
export function drawMiningLaserBeam(
  context: CanvasRenderingContext2D,
  start: ScreenPoint,
  end: ScreenPoint,
  width: number,
  strength: number,
  pulse: number
): void {
  drawWorkBeam(context, start, end, {
    glowColor: 'rgba(255, 54, 30, .85)',
    glowStrokeColor: 'rgba(238, 62, 40, ' + (0.62 + pulse * 0.3) + ')',
    glowWidth: width,
    glowBlur: 5 + pulse * 6,
    glowAlpha: strength,
    coreColor: 'rgba(238, 62, 40, ' + (0.62 + pulse * 0.3) + ')',
    coreWidth: width,
    coreBlur: 0,
  });
}
