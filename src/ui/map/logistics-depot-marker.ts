import type { WorldPoint } from '../../core/world-types';

export function drawLogisticsDepotMarker(
  context: CanvasRenderingContext2D,
  point: WorldPoint,
  radius: number,
  radar = false
): void {
  const x = radius * 0.86;
  const y = radius * 0.52;
  const depth = radius * 0.22;
  context.save();
  context.translate(point.x, point.y);
  context.strokeStyle = radar ? '#79d7a4' : '#a9bdc7';
  context.fillStyle = radar ? '#10281f' : '#52636a';
  context.lineWidth = 1.2;
  context.fillRect(-x, -y, 2 * x, 2 * y);
  context.strokeRect(-x, -y, 2 * x, 2 * y);
  context.fillStyle = radar ? '#173a2b' : '#778991';
  context.beginPath();
  context.moveTo(-x, -y);
  context.lineTo(-x + depth, -y - depth);
  context.lineTo(x + depth, -y - depth);
  context.lineTo(x, -y);
  context.closePath();
  context.fill();
  context.stroke();
  context.beginPath();
  context.moveTo(x, -y);
  context.lineTo(x + depth, -y - depth);
  context.lineTo(x + depth, y - depth);
  context.lineTo(x, y);
  context.closePath();
  context.fill();
  context.stroke();
  for (const seam of [-0.5, 0, 0.5]) {
    context.beginPath();
    context.moveTo(x * seam, -y);
    context.lineTo(x * seam, y);
    context.stroke();
  }
  context.restore();
}
