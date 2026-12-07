import type { WorldPoint } from '../../core/world-types';

import { projectSpaceOffset, type SpaceViewOrientation } from '../space/space-view-projection';

export function drawStarMapWreckMarker(
  ctx: CanvasRenderingContext2D,
  point: WorldPoint,
  radius: number,
  orientation?: SpaceViewOrientation
): void {
  if (orientation) {
    drawSpatialWreck(ctx, point, radius, orientation);
    return;
  }
  ctx.strokeStyle = '#a68d7d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(point.x - radius, point.y + radius * 0.5);
  ctx.lineTo(point.x + radius * 0.8, point.y - radius * 0.5);
  ctx.moveTo(point.x - radius * 0.6, point.y - radius * 0.7);
  ctx.lineTo(point.x + radius, point.y + radius * 0.7);
  ctx.stroke();
}

function drawSpatialWreck(
  context: CanvasRenderingContext2D,
  point: WorldPoint,
  radius: number,
  orientation: SpaceViewOrientation
): void {
  // Retain the original crossed silhouette, with separated depths and a debris trail.
  const segments = [
    [-1, 0.5, 0.08, -0.15, 0.08, 0.13],
    [0.12, -0.08, 0.1, 0.8, -0.5, -0.1],
    [-0.6, -0.7, -0.12, -0.04, -0.14, 0],
    [0.12, 0.04, 0.03, 1, 0.7, 0.12],
  ];
  context.save();
  context.lineCap = 'butt';
  context.strokeStyle = '#715b50';
  context.lineWidth = Math.max(2, radius * 0.34);
  for (const [ax, ay, az, bx, by, bz] of segments) {
    const start = projectSpaceOffset(ax! * radius, ay! * radius, az! * radius, orientation);
    const end = projectSpaceOffset(bx! * radius, by! * radius, bz! * radius, orientation);
    context.beginPath();
    context.moveTo(point.x + start.x, point.y + start.y);
    context.lineTo(point.x + end.x, point.y + end.y);
    context.stroke();
  }
  context.fillStyle = '#a68d7d';
  for (let index = 0; index < 9; index += 1) {
    const angle = index * 2.399;
    const spread = radius * (0.25 + (index % 4) * 0.19);
    const offset = projectSpaceOffset(
      Math.cos(angle) * spread,
      Math.sin(angle) * spread,
      Math.sin(index * 2.71) * radius * 0.2,
      orientation
    );
    const size = Math.max(1, radius * 0.07);
    context.fillRect(point.x + offset.x - size / 2, point.y + offset.y - size / 2, size, size);
  }
  context.restore();
}
