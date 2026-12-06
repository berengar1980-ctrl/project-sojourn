import { LOGISTICS_DEPOT_IDS } from '../../core/logistics-depot';
import type { WorldLocation } from '../../core/world-types';
import { mapY } from './narrows-coordinates';

export const narrowsLogisticsDepots: readonly WorldLocation[] = [
  {
    id: LOGISTICS_DEPOT_IDS[0],
    name: 'Depot Alpha',
    kind: 'station',
    stationType: 'utility',
    position: { x: 1380, y: mapY(3200) },
    radius: 24,
    description: 'Logistikdepot im westlichen Sektor. Lokalen Umschlagpunkt anfliegen.',
    activities: {},
    dangerLevel: 1,
  },
  {
    id: LOGISTICS_DEPOT_IDS[1],
    name: 'Depot Beta',
    kind: 'station',
    stationType: 'utility',
    position: { x: 4780, y: mapY(1250) },
    radius: 24,
    description: 'Logistikdepot im nördlichen Sektor. Lokalen Umschlagpunkt anfliegen.',
    activities: {},
    dangerLevel: 1,
  },
  {
    id: LOGISTICS_DEPOT_IDS[2],
    name: 'Depot Gamma',
    kind: 'station',
    stationType: 'utility',
    position: { x: 4700, y: mapY(4250) },
    radius: 24,
    description: 'Logistikdepot im südöstlichen Sektor. Lokalen Umschlagpunkt anfliegen.',
    activities: {},
    dangerLevel: 1,
  },
];
