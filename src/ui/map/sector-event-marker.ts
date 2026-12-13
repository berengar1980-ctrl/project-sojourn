import type { WorldPoint } from '../../core/world-types';
import type { StarMapWorldEvent } from '../../features/star-map/star-map-view-model';

export function drawSectorEventMarker(
  context: CanvasRenderingContext2D,
  id: string,
  point: WorldPoint,
  radius: number,
  events: readonly StarMapWorldEvent[] = []
): void {
  const freight = events.filter((event) => event.locationId === id && event.freight);
  if (freight.length) drawFreightMarker(context, point, radius, freight);
  const distress = id.startsWith('salvage-distress-') || id.startsWith('salvage-special-pod-');
  if (!distress && !id.startsWith('salvage-special-')) return;
  context.save();
  context.strokeStyle = distress ? '#ff9d60' : '#6de2e8';
  context.lineWidth = 3;
  context.shadowColor = distress ? '#ff8a42' : '#42dbe8';
  context.shadowBlur = 14;
  context.beginPath();
  context.arc(point.x, point.y, radius + 6, 0, Math.PI * 2);
  context.stroke();
  context.textAlign = 'center';
  context.font = 'bold 12px monospace';
  context.fillStyle = distress ? '#ffb27b' : '#8df4f5';
  context.fillText(distress ? 'NOTRUF' : 'BERGUNG', point.x, point.y - radius - 14);
  context.restore();
}

function drawFreightMarker(
  context: CanvasRenderingContext2D,
  point: WorldPoint,
  radius: number,
  events: readonly StarMapWorldEvent[]
): void {
  const distress = events.some((event) => event.freight === 'distress');
  const delivery = events.some((event) => event.freight === 'delivery');
  const color = distress ? '#ffb27b' : '#9fe4ba';
  const label = distress ? 'FRACHTNOTRUF' : delivery ? 'FRACHTZIEL' : 'F';
  context.save();
  context.strokeStyle = color;
  context.lineWidth = 1.5;
  context.beginPath();
  context.arc(point.x, point.y, radius + 5, 0, Math.PI * 2);
  context.stroke();
  context.fillStyle = color;
  context.textAlign = 'center';
  context.font = 'bold 11px monospace';
  context.fillText(label, point.x, point.y - radius - 9);
  context.restore();
}
