import type { SalvageSpaceViewModel } from '../../features/salvage/salvage-space-view-model';
import type { DepotTransferProgress } from '../../core/logistics-depot';
import type { WorldPoint } from '../../core/world-types';
import type { MapCamera } from '../map/map-camera';
import { projectHardpoint, type ShipScreenGeometry } from '../ships/ship-hardpoint-projector';
import { drawWorkBeam } from '../local-operations/work-beam-visual';
import { salvageWorkInRange } from '../../systems/salvage/salvage-work-navigation';
function fractional(value: number): number {
  return value - Math.floor(value);
}

export function drawPlayerSalvageWorkEffect(
  context: CanvasRenderingContext2D,
  camera: MapCamera,
  model: SalvageSpaceViewModel,
  geometry: ShipScreenGeometry,
  width: number,
  height: number,
  timeSeconds: number
): void {
  if (model.depotTransfer) {
    drawDepotTransferEffect(context, camera, model, model.ship.position, model.depotTransfer, {
      width,
      height,
      timeSeconds,
    });
    return;
  }
  if (model.phase !== 'stripping' && model.phase !== 'extracting-component') return;
  const wreck = model.wrecks.find((entry) => entry.isWorkTarget);
  if (!wreck || !salvageWorkInRange(model.ship.position, wreck)) return;
  drawSalvageWorkEffect(
    context,
    camera,
    geometry,
    model.ship.hardpoints,
    wreck.position,
    model.phase === 'extracting-component',
    model.operationProgress ?? 0,
    width,
    height,
    timeSeconds
  );
}

export function drawSalvageWorkEffect(
  context: CanvasRenderingContext2D,
  camera: MapCamera,
  geometry: ShipScreenGeometry,
  shipHardpoints: SalvageSpaceViewModel['ship']['hardpoints'],
  wreckPosition: { readonly x: number; readonly y: number },
  component: boolean,
  progress: number,
  width: number,
  height: number,
  timeSeconds: number
): void {
  const wreckPoint = camera.worldToScreen(wreckPosition, width, height);
  const hardpoints = shipHardpoints.tractorBeams ?? [];
  const emitters =
    hardpoints.length > 0
      ? hardpoints.map((hardpoint) => projectHardpoint(hardpoint, shipHardpoints, geometry))
      : [geometry.center];
  const collectionPoints = shipHardpoints.collectionPoints ?? hardpoints;
  const destinations = collectionPoints.length
    ? collectionPoints.map((point) => projectHardpoint(point, shipHardpoints, geometry))
    : [geometry.center];
  const pulse = 0.68 + Math.sin(timeSeconds * 7.5) * 0.2;
  context.save();
  for (const emitter of emitters) {
    drawWorkBeam(context, emitter, wreckPoint, {
      glowColor: component ? 'rgba(110, 214, 255, 0.8)' : 'rgba(235, 180, 83, 0.78)',
      glowStrokeColor: component
        ? `rgba(128, 220, 255, ${0.34 + pulse * 0.28})`
        : `rgba(239, 187, 91, ${0.32 + pulse * 0.3})`,
      glowWidth: 5.5,
      glowBlur: 8 + pulse * 5,
      coreColor: component
        ? `rgba(220, 248, 255, ${0.64 + pulse * 0.25})`
        : `rgba(255, 230, 164, ${0.62 + pulse * 0.28})`,
      coreWidth: 1.1,
      coreBlur: 2,
      coreDash: [7, 5],
      dashOffset: -timeSeconds * 24,
      lineCap: 'round',
    });
  }
  context.setLineDash([]);
  for (let index = 0; index < 9; index += 1) {
    const destination = destinations[index % destinations.length] ?? geometry.center;
    const phase = fractional(timeSeconds * (0.55 + index * 0.017) + index * 0.137 + progress * 0.2);
    const curve = Math.sin(phase * Math.PI) * (index % 2 === 0 ? 8 : -8);
    const dx = destination.x - wreckPoint.x;
    const dy = destination.y - wreckPoint.y;
    const length = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / length;
    const ny = dx / length;
    const x = wreckPoint.x + dx * phase + nx * curve;
    const y = wreckPoint.y + dy * phase + ny * curve;
    const alpha = Math.sin(phase * Math.PI) * 0.78;
    context.fillStyle = component
      ? `rgba(176, 232, 255, ${alpha})`
      : `rgba(220, 192, 132, ${alpha})`;
    context.beginPath();
    context.arc(x, y, component ? 2.2 : 1.5 + (index % 3) * 0.55, 0, Math.PI * 2);
    context.fill();
  }
  context.strokeStyle = component
    ? `rgba(146, 225, 255, ${0.42 + pulse * 0.24})`
    : `rgba(255, 194, 93, ${0.38 + pulse * 0.28})`;
  context.lineWidth = 1.4;
  context.beginPath();
  context.arc(wreckPoint.x, wreckPoint.y, 12 + pulse * 5, 0, Math.PI * 2);
  context.stroke();
  context.restore();
}

/** Shared player/NPC cargo stream; cargo blocks travel in the actual transfer direction. */
export function drawDepotTransferEffect(
  context: CanvasRenderingContext2D,
  camera: MapCamera,
  model: SalvageSpaceViewModel,
  shipPosition: WorldPoint,
  transfer: DepotTransferProgress,
  viewport: { width: number; height: number; timeSeconds: number }
): void {
  const depot = model.wrecks.find((wreck) => wreck.id === transfer.depotId);
  if (!depot) return;
  const { width, height, timeSeconds } = viewport;
  const ship = camera.worldToScreen(shipPosition, width, height);
  const center = camera.worldToScreen(depot.position, width, height);
  const dx = ship.x - center.x;
  const dy = ship.y - center.y;
  const length = Math.max(1, Math.hypot(dx, dy));
  const port = {
    x: center.x + (dx / length) * camera.scale(depot.radius * 0.48),
    y: center.y + (dy / length) * camera.scale(depot.radius * 0.48),
  };
  const from = transfer.pickup ? port : ship;
  const to = transfer.pickup ? ship : port;
  drawWorkBeam(context, from, to, {
    glowColor: '#67d6d3',
    glowStrokeColor: 'rgba(86, 204, 206, 0.48)',
    glowWidth: 6,
    glowBlur: 9,
    coreColor: 'rgba(203, 250, 239, 0.9)',
    coreWidth: 1.3,
    coreBlur: 2,
    coreDash: [8, 6],
    dashOffset: -timeSeconds * 30,
  });
  context.save();
  context.fillStyle = '#b7eee0';
  context.shadowColor = '#55d6c9';
  context.shadowBlur = 5;
  for (let index = 0; index < 8; index++) {
    const t = fractional(timeSeconds * 1.3 + index / 8);
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    context.globalAlpha = Math.sin(t * Math.PI) * 0.9;
    context.fillRect(x - 2, y - 2, 4, 4);
  }
  context.restore();
}
