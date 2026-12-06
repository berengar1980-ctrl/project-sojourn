import type { SalvageField } from '../../core/salvage-types';
import type { WorldLocation, WorldPoint } from '../../core/world-types';
import { seededLocalGate } from '../../core/local-space-exit';
import { createDuelField, DUEL_MAPS } from '../combat/duel-arena-presets';

const DEPOT_RADIUS = 220;

function depotPosition(field: SalvageField): WorldPoint {
  const gate = seededLocalGate(field.width, field.height, field.seed);
  const bodies = [
    ...field.wrecks,
    ...(field.debris ?? []),
    ...(field.sections ?? []),
    ...(field.nativeAsteroids ?? []),
  ];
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

/** Select one of the five native presets from the existing deterministic field seed. */
export function createLogisticsDepotField(location: WorldLocation, seed: number): SalvageField {
  const preset = DUEL_MAPS[Math.abs(Math.trunc(seed)) % DUEL_MAPS.length]!.id;
  const native = createDuelField(preset, seed, location.id);
  const field: SalvageField = native.salvage ?? {
    id: 'logistics-field:' + location.id + ':' + seed,
    sourceLocationId: location.id,
    seed,
    width: native.arena.width,
    height: native.arena.height,
    wrecks: [],
    ...(native.mining ? { nativeAsteroids: native.mining.asteroids } : {}),
  };
  // Native rocks remain the same physical objects but cannot supply additional cargo.
  for (const asteroid of field.nativeAsteroids ?? []) asteroid.deposits.length = 0;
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
    driftVelocity: { x: 0.65, y: -0.35 },
    rotation3d: { x: 0, y: 0, z: 0 },
    spin3d: { x: 0, y: 0, z: 0.002 },
    integrity: 100,
    resources: [],
    component: null,
    componentStatus: 'none',
    inspected: true,
    scanLevel: 'analyzed',
  });
  return field;
}
