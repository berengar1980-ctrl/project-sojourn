import type { SalvageField } from '../../core/salvage-types';
import type { WorldLocation } from '../../core/world-types';
import { COMBAT_MAP_WIDTH, COMBAT_MAP_HEIGHT } from '../../core/combat-map-dimensions';

const DEPOT_RADIUS = 220;

/** Empty logistics map; retain the legacy field ID for existing career checkpoints. */
export function createLogisticsDepotField(location: WorldLocation, seed: number): SalvageField {
  const legacyScrap = Math.abs(Math.trunc(seed)) % 5 >= 3;
  const field: SalvageField = {
    id: legacyScrap
      ? location.id + '-salvage-' + seed
      : 'logistics-field:' + location.id + ':' + seed,
    sourceLocationId: location.id,
    seed,
    width: COMBAT_MAP_WIDTH,
    height: COMBAT_MAP_HEIGHT,
    wrecks: [],
  };
  const position = { x: field.width / 2, y: field.height / 2 };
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
