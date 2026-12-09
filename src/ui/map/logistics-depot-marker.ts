import type { WorldPoint } from '../../core/world-types';

import { projectSpaceOffset, type SpaceViewOrientation } from '../space/space-view-projection';

function drawProjectedDepot(
  context: CanvasRenderingContext2D,
  point: WorldPoint,
  radius: number,
  orientation: SpaceViewOrientation
): void {
  const x = radius * 0.86;
  const y = radius * 0.52;
  const z = radius * 0.28;
  const vertices = [
    [-x, -y, -z],
    [x, -y, -z],
    [x, y, -z],
    [-x, y, -z],
    [-x, -y, z],
    [x, -y, z],
    [x, y, z],
    [-x, y, z],
  ].map(([vx, vy, vz]) => projectSpaceOffset(vx!, vy!, vz!, orientation));
  const faces = [
    { indices: [0, 1, 2, 3], fill: '#293940' },
    { indices: [0, 1, 5, 4], fill: '#4c626c' },
    { indices: [1, 2, 6, 5], fill: '#3a505a' },
    { indices: [2, 3, 7, 6], fill: '#53666e' },
    { indices: [3, 0, 4, 7], fill: '#657980' },
    { indices: [4, 5, 6, 7], fill: '#879aa1' },
  ]
    .map((face) => ({
      ...face,
      depth: face.indices.reduce((sum, index) => sum + vertices[index]!.depth, 0) / 4,
    }))
    .sort((a, b) => a.depth - b.depth);
  context.save();
  context.translate(point.x, point.y);
  context.strokeStyle = '#a9bdc7';
  context.lineWidth = 1.1;
  for (const face of faces) {
    context.fillStyle = face.fill;
    context.beginPath();
    for (const [index, vertexIndex] of face.indices.entries()) {
      const vertex = vertices[vertexIndex]!;
      if (index === 0) context.moveTo(vertex.x, vertex.y);
      else context.lineTo(vertex.x, vertex.y);
    }
    context.closePath();
    context.fill();
    context.stroke();
  }
  for (const seam of [-0.5, 0, 0.5]) {
    const from = projectSpaceOffset(x * seam, -y, z, orientation);
    const to = projectSpaceOffset(x * seam, y, z, orientation);
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();
  }
  context.restore();
}

export function drawLogisticsDepotMarker(
  context: CanvasRenderingContext2D,
  point: WorldPoint,
  radius: number,
  radar = false,
  orientation?: SpaceViewOrientation
): void {
  if (orientation && !radar) {
    drawProjectedDepot(context, point, radius, orientation);
    return;
  }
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
