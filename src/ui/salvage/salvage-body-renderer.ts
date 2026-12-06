import { isLogisticsDepotId } from '../../core/logistics-depot';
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
    drawLogisticsDepotMarker(context, { x: 0, y: 0 }, radius);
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
    context.translate(point.x, point.y);
    drawSalvageSection3d(context, section, radius, timeSeconds);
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
    context.translate(point.x, point.y);
    drawSalvageWreckBody(context, wreck, radius, timeSeconds);
    context.restore();
  }
}
