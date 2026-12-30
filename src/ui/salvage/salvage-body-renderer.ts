import { applyDetailBodyLighting } from '../space/detail-space-lighting';
import { DEPOT_SHIELD_MINOR_RATIO, isLogisticsDepotId } from '../../core/logistics-depot';
import { drawLogisticsDepotMarker } from '../map/logistics-depot-marker';
import type {
  SalvageWreck,
  SalvageField,
  SalvageDebris,
  SalvageSection,
} from '../../core/salvage-types';
import type { MapCamera } from '../map/map-camera';
import { drawSalvageContainer3d } from './salvage-container-mesh';
import { drawSalvageDebris3d } from './salvage-debris-mesh';
import { drawSalvageSection3d } from './salvage-section-mesh';
import { drawCombatWreck3d } from './combat-wreck-mesh';
import { drawWreckResidualEffects, wreckEffectSeed } from '../space/wreck-field-atmosphere';

let depotImage: HTMLImageElement | undefined;

function drawDepotStation(
  context: CanvasRenderingContext2D,
  radius: number,
  rotation: number
): void {
  if (!depotImage && typeof Image !== 'undefined') {
    depotImage = new Image();
    depotImage.src = './depots/logistics-depot.webp';
  }
  context.save();
  context.rotate(rotation);
  context.beginPath();
  context.ellipse(0, 0, radius, radius * DEPOT_SHIELD_MINOR_RATIO, 0, 0, Math.PI * 2);
  context.fillStyle = 'rgba(76, 158, 218, 0.045)';
  context.fill();
  if (depotImage?.complete && depotImage.naturalWidth > 0) {
    const width = radius * 1.7;
    const height = width * (depotImage.naturalHeight / depotImage.naturalWidth);
    context.imageSmoothingQuality = 'high';
    context.drawImage(depotImage, -width / 2, -height / 2, width, height);
  } else {
    drawLogisticsDepotMarker(context, { x: 0, y: 0 }, radius * 0.8);
  }
  context.beginPath();
  context.ellipse(0, 0, radius, radius * DEPOT_SHIELD_MINOR_RATIO, 0, 0, Math.PI * 2);
  context.strokeStyle = 'rgba(109, 195, 247, 0.62)';
  context.lineWidth = 1.2;
  context.shadowColor = 'rgba(71, 151, 238, 0.55)';
  context.shadowBlur = 5;
  context.stroke();
  context.restore();
}

export function drawSalvageWreckBody(
  context: CanvasRenderingContext2D,
  wreck: {
    readonly id?: string;
    readonly rotation: number;
    readonly combatWreckVariant?: SalvageWreck['combatWreckVariant'];
    readonly sectionVariant?: SalvageWreck['sectionVariant'];
    readonly debrisVariant?: SalvageWreck['debrisVariant'];
    readonly containerVariant?: SalvageWreck['containerVariant'];
    readonly rotation3d?: SalvageWreck['rotation3d'];
    readonly effectSeed?: SalvageWreck['effectSeed'];
  },
  radius: number,
  timeSeconds: number
): void {
  if (isLogisticsDepotId(wreck.id)) {
    drawDepotStation(context, radius, wreck.rotation);
  } else if (wreck.combatWreckVariant) {
    drawCombatWreck3d(
      context,
      wreck.combatWreckVariant,
      radius,
      wreck.rotation3d ?? { x: 0, y: 0, z: wreck.rotation },
      timeSeconds,
      wreck.effectSeed ?? 0
    );
  } else if (wreck.sectionVariant) {
    drawSalvageSection3d(
      context,
      {
        variant: wreck.sectionVariant,
        rotation3d: wreck.rotation3d ?? { x: 0, y: 0, z: wreck.rotation },
        effectSeed: wreck.effectSeed ?? 0,
      },
      radius,
      timeSeconds
    );
  } else if (wreck.debrisVariant) {
    drawSalvageDebris3d(
      context,
      {
        variant: wreck.debrisVariant,
        rotation3d: wreck.rotation3d ?? { x: 0, y: 0, z: wreck.rotation },
        effectSeed: wreck.effectSeed ?? 0,
      },
      radius,
      timeSeconds
    );
  } else {
    drawSalvageContainer3d(
      context,
      wreck.containerVariant ?? 'standard',
      radius,
      wreck.rotation3d ?? { x: 0, y: 0, z: wreck.rotation }
    );
  }
  if (!isLogisticsDepotId(wreck.id) && (wreck.combatWreckVariant || wreck.sectionVariant)) {
    drawWreckResidualEffects(
      context,
      radius,
      wreck.rotation3d?.z ?? wreck.rotation,
      timeSeconds,
      wreckEffectSeed(wreck.id, wreck.effectSeed)
    );
  }
}

export function drawSalvageFieldFragments(
  context: CanvasRenderingContext2D,
  camera: MapCamera,
  sections: readonly SalvageSection[],
  debris: readonly SalvageDebris[],
  width: number,
  height: number,
  timeSeconds: number,
  thrown: ReadonlySet<string> = new Set()
): void {
  for (const section of sections) {
    const point = camera.worldToScreen(section.position, width, height);
    const radius = camera.scale(section.radius);
    const padding = Math.max(25, radius * 1.55);
    if (
      point.x < -padding ||
      point.y < -padding ||
      point.x > width + padding ||
      point.y > height + padding
    )
      continue;
    context.save();
    applyDetailBodyLighting(context, point, radius);
    context.translate(point.x, point.y);
    drawSalvageSection3d(context, section, radius, timeSeconds);
    drawWreckResidualEffects(
      context,
      radius,
      section.rotation3d.z,
      timeSeconds,
      wreckEffectSeed(section.id, section.effectSeed)
    );
    context.restore();
  }
  for (const part of debris) {
    if (thrown.has(part.id)) continue;
    const point = camera.worldToScreen(part.position, width, height);
    const radius = camera.scale(part.radius);
    const padding = Math.max(20, radius * 1.5);
    if (
      point.x < -padding ||
      point.y < -padding ||
      point.x > width + padding ||
      point.y > height + padding
    )
      continue;
    context.save();
    applyDetailBodyLighting(context, point, radius);
    context.translate(point.x, point.y);
    drawSalvageDebris3d(context, part, radius, timeSeconds);
    context.restore();
  }
}

export function drawSalvageFieldScenery(
  context: CanvasRenderingContext2D,
  camera: MapCamera,
  field: SalvageField,
  width: number,
  height: number,
  timeSeconds: number
): void {
  drawSalvageFieldFragments(
    context,
    camera,
    field.sections ?? [],
    field.debris ?? [],
    width,
    height,
    timeSeconds
  );
  for (const wreck of field.wrecks) {
    const point = camera.worldToScreen(wreck.position, width, height);
    const radius = camera.scale(wreck.radius);
    const padding = Math.max(19, radius + 10) + 30;
    if (
      point.x < -padding ||
      point.y < -padding ||
      point.x > width + padding ||
      point.y > height + padding
    )
      continue;
    context.save();
    applyDetailBodyLighting(context, point, radius);
    context.translate(point.x, point.y);
    drawSalvageWreckBody(context, wreck, radius, timeSeconds);
    context.restore();
  }
}
