import type { LocalSpaceViewModel } from '../../features/local-space/local-space-view-model';
import type { MapCamera } from '../map/map-camera';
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
