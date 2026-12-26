import type {
  LocalAsteroidView,
  LocalSpaceViewModel,
} from '../../features/local-space/local-space-view-model';
import type { MapCamera, ScreenPoint } from '../map/map-camera';
import { drawTargetDetailScanAtWorld, drawWideAreaScan } from '../local-operations/scan-effects';

export function drawLocalShortRangeScan(
  context: CanvasRenderingContext2D,
  camera: MapCamera,
  model: LocalSpaceViewModel,
  width: number,
  height: number,
  timeSeconds: number
): void {
  const progress = model.shortRangeScanProgress;
  const target = model.scanContact ?? model.scanTarget;
  if (progress === null || !target) return;
  drawTargetDetailScanAtWorld(
    context,
    camera,
    target.position,
    target.radius,
    width,
    height,
    progress,
    timeSeconds
  );
}

export function drawLocalLongRangeScan(
  context: CanvasRenderingContext2D,
  camera: MapCamera,
  model: LocalSpaceViewModel,
  width: number,
  height: number,
  timeSeconds: number
): void {
  if (model.radioOrder) {
    drawWideAreaScan(
      context,
      camera.worldToScreen(model.ship.position, width, height),
      model.radioOrder.progress,
      timeSeconds,
      width,
      height
    );
  }
  const progress = model.longRangeScanProgress;
  if (progress === null) return;
  drawWideAreaScan(
    context,
    camera.worldToScreen(model.ship.position, width, height),
    progress,
    timeSeconds,
    width,
    height
  );
}

export function drawLocalScanMarker(
  context: CanvasRenderingContext2D,
  asteroid: LocalAsteroidView,
  point: ScreenPoint,
  radius: number
): void {
  if (asteroid.scanLevel === 'unscanned') return;

  context.save();
  context.setLineDash(asteroid.scanLevel === 'surveyed' ? [3, 4] : []);
  context.lineWidth = asteroid.scanLevel === 'analyzed' ? 1.8 : 1.2;

  if (asteroid.surveyResult === 'empty') {
    context.strokeStyle = 'rgba(126, 137, 145, .72)';
  } else if (asteroid.scanLevel === 'analyzed') {
    context.strokeStyle = 'rgba(103, 209, 232, .9)';
  } else {
    context.strokeStyle = 'rgba(126, 220, 151, .82)';
  }

  context.beginPath();
  context.arc(point.x, point.y, radius + 4, 0, Math.PI * 2);
  context.stroke();
  context.restore();
}

export function drawLocalScanCallout(
  context: CanvasRenderingContext2D,
  asteroid: LocalAsteroidView,
  point: ScreenPoint,
  radius: number,
  lines: readonly string[]
): void {
  if (lines.length === 0) return;

  const startX = point.x + radius * 0.72;
  const startY = point.y - radius * 0.72;
  const bendX = startX + 10;
  const bendY = startY - 10;
  const endX = bendX + 8;

  context.save();
  context.strokeStyle =
    asteroid.scanLevel === 'analyzed' ? 'rgba(121, 220, 237, .82)' : 'rgba(139, 192, 153, .72)';
  context.fillStyle =
    asteroid.scanLevel === 'analyzed' ? 'rgba(179, 235, 244, .92)' : 'rgba(168, 205, 178, .84)';
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(startX, startY);
  context.lineTo(bendX, bendY);
  context.lineTo(endX, bendY);
  context.stroke();
  context.font = '9px ui-monospace, SFMono-Regular, Consolas, monospace';
  context.textBaseline = 'middle';
  lines.forEach((line, index) => {
    context.fillText(line, endX + 4, bendY + index * 12);
  });
  context.restore();
}

export function localScanCalloutLines(asteroid: LocalAsteroidView): readonly string[] {
  if (asteroid.surveyResult === 'empty') return ['LEER'];
  if (asteroid.scanLevel === 'unscanned') {
    return asteroid.deposits
      .filter((deposit) => deposit.resourceName !== null)
      .map((deposit) => deposit.resourceName!.toUpperCase());
  }
  if (asteroid.scanLevel === 'surveyed') {
    return asteroid.deposits.map((deposit) => deposit.resourceName?.toUpperCase() ?? '???');
  }

  return asteroid.deposits.map((deposit) => {
    const name = deposit.resourceName?.toUpperCase() ?? '???';
    const amount = Math.round(deposit.estimatedAmount ?? 0);
    return name + ' · ~' + amount;
  });
}
