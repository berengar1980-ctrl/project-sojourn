import type { ScreenPoint } from '../map/map-camera';
import type { ShipScreenGeometry } from './ship-hardpoint-projector';

const NPC_NAME_MINIMUM_RELATIVE_ZOOM = 1.55;
const FIELD_SHIP_NAME_COLOR = 'rgba(184, 210, 216, .78)';

/** Shared label typography and baseline for ships in local fields and combat. */
export function drawFieldShipName(
  context: CanvasRenderingContext2D,
  name: string,
  point: ScreenPoint,
  geometry: ShipScreenGeometry,
  color = FIELD_SHIP_NAME_COLOR
): void {
  context.fillStyle = color;
  context.font = '9px ui-monospace, monospace';
  context.textAlign = 'center';
  context.fillText(name, point.x, point.y + geometry.height / 2 + 12);
}

export function drawFieldNpcSelection(
  context: CanvasRenderingContext2D,
  point: ScreenPoint,
  geometry: ShipScreenGeometry
): void {
  context.save();
  context.strokeStyle = 'rgba(235, 91, 76, .95)';
  context.lineWidth = 2;
  context.beginPath();
  context.arc(
    point.x,
    point.y,
    Math.max(geometry.width, geometry.height) * 0.65 + 7,
    0,
    Math.PI * 2
  );
  context.stroke();
  context.restore();
}

export function drawFieldNpcName(
  context: CanvasRenderingContext2D,
  name: string,
  point: ScreenPoint,
  geometry: ShipScreenGeometry,
  namesVisible: boolean,
  relativeZoom: number
): void {
  if (!namesVisible || relativeZoom < NPC_NAME_MINIMUM_RELATIVE_ZOOM) return;
  drawFieldShipName(context, name, point, geometry);
}
