import type { SalvageField } from '../../core/salvage-types';
import type { WorldLocation, WorldPoint } from '../../core/world-types';
import { seededLocalGate } from '../../core/local-space-exit';
import { createDuelField } from '../combat/duel-arena-presets';

const DEPOT_RADIUS = 110;

function depotPosition(field: SalvageField): WorldPoint {
  const gate = seededLocalGate(field.width, field.height, field.seed);
  const bodies = [...field.wrecks, ...(field.debris ?? [])];
  let best = { x: field.width / 2, y: field.height / 2 };
  let bestClearance = -Infinity;
  for (const x of [0.3, 0.4, 0.5, 0.6, 0.7]) {
    for (const y of [0.3, 0.4, 0.5, 0.6, 0.7]) {
      const point = { x: field.width * x, y: field.height * y };
      const clearance = Math.min(
        Math.hypot(point.x - gate.x, point.y - gate.y) - 200,
        ...bodies.map(
          (body) => Math.hypot(point.x - body.position.x, point.y - body.position.y) - body.radius
        )
      );
      if (clearance <= bestClearance) continue;
      best = point;
      bestClearance = clearance;
    }
  }
  return best;
}

/** Reuse the two native wreck presets. Scenery is not an additional salvage source. */
export function createLogisticsDepotField(location: WorldLocation, seed: number): SalvageField {
  const preset = seed % 2 === 0 ? 'scrap_scattered' : 'scrap_field';
  const field = createDuelField(preset, seed, location.id).salvage!;
  const position = depotPosition(field);
  // No economic resources are created by a visit to a logistics location.
  for (let index = 0; index < field.wrecks.length; index += 1) {
    const wreck = field.wrecks[index]!;
    field.wrecks[index] = {
      ...wreck,
      resources: [],
      component: null,
      componentStatus: 'none',
      boardingHostiles: 0,
    };
  }
  field.wrecks.push({
    id: location.id,
    name: location.name,
    kind: 'freighter',
    quality: 3,
    sectionVariant: 'cargo-bay',
    position,
    radius: DEPOT_RADIUS,
    rotation: 0,
    driftVelocity: { x: 0, y: 0 },
    rotation3d: { x: 0, y: 0, z: 0 },
    spin3d: { x: 0, y: 0, z: 0 },
    integrity: 100,
    resources: [],
    component: null,
    componentStatus: 'none',
    inspected: true,
    scanLevel: 'analyzed',
  });
  return field;
}
