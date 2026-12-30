import type { SalvageWreckView } from '../../features/salvage/salvage-space-view-model';
import { isLogisticsDepotId } from '../../core/logistics-depot';

export function drawWreckSelection(
  context: CanvasRenderingContext2D,
  wreck: SalvageWreckView,
  point: { x: number; y: number },
  radius: number
): void {
  if (!wreck.isSelected && !wreck.isWorkTarget) return;
  context.save();
  context.strokeStyle = wreck.isWorkTarget
    ? 'rgba(232, 184, 96, 0.95)'
    : 'rgba(130, 206, 224, 0.86)';
  context.lineWidth = 1.5;
  context.setLineDash(wreck.inspected ? [] : [5, 4]);
  context.beginPath();
  if (!wreck.id.startsWith('event-wreck-salvage-distress-')) {
    context.arc(point.x, point.y, radius + 10, 0, Math.PI * 2);
  } else {
    const extent = radius + 12;
    const arm = 12;
    for (const xSide of [-1, 1]) {
      for (const ySide of [-1, 1]) {
        const x = point.x + xSide * extent;
        const y = point.y + ySide * extent;
        context.moveTo(x - xSide * arm, y);
        context.lineTo(x, y);
        context.lineTo(x, y - ySide * arm);
      }
    }
  }
  context.stroke();
  context.restore();
}

export function drawWreckScanCallout(
  context: CanvasRenderingContext2D,
  wreck: SalvageWreckView,
  point: { x: number; y: number },
  radius: number,
  scanLabelsVisible: boolean
): void {
  if (isLogisticsDepotId(wreck.id)) {
    context.fillStyle = '#d1e4eb';
    context.font = '12px ui-monospace, monospace';
    context.fillText(wreck.name.toUpperCase(), point.x + radius + 8, point.y);
    return;
  }
  if (!scanLabelsVisible) return;
  if (wreck.scanLevel === 'surveyed' || wreck.scanLevel === 'analyzed') {
    const lines =
      wreck.scanLevel === 'analyzed'
        ? wreck.resources.length > 0
          ? wreck.resources.map(
              (resource) =>
                resource.name.toUpperCase() + ' · ' + Math.round(resource.remaining) + ' t'
            )
          : ['LEER']
        : ['???'];
    const x = point.x + radius * 0.72;
    const y = point.y - radius * 0.72;
    context.save();
    context.strokeStyle = wreck.inspected ? 'rgba(121,220,237,.82)' : 'rgba(139,192,153,.72)';
    context.fillStyle = wreck.inspected ? 'rgba(179,235,244,.92)' : 'rgba(168,205,178,.84)';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + 10, y - 10);
    context.lineTo(x + 18, y - 10);
    context.stroke();
    context.font = '9px ui-monospace, monospace';
    lines.forEach((line, index) => context.fillText(line, x + 22, y - 10 + index * 12));
    context.restore();
  }
}
