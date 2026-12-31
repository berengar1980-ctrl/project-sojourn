import { makePort } from './sector-ports';
import type { PortProfile } from './sector-port-profiles';

const profiles: readonly PortProfile[] = [
  {
    locationId: 'tutorial-colony',
    subtitle: 'Hauptkolonie',
    economy: 'Landwirtschaft und Versorgung',
    population: '420.000',
    security: 'high',
    produces: ['grain', 'vegetables', 'water', 'medical', 'clothing'],
    needs: ['steel', 'machine-parts', 'electronics', 'tools'],
  },
  {
    locationId: 'tutorial-industry',
    subtitle: 'Industriewelt',
    economy: 'Metallurgie, Maschinenbau und Treibstoff',
    population: '135.000',
    security: 'high',
    shipyard: true,
    produces: [
      'steel',
      'machine-parts',
      'industry-parts',
      'tools',
      'spare-parts',
      'synthetic-fuel',
      'electronics',
    ],
    needs: [
      'ferrite',
      'silicite',
      'carbon',
      'cuprium',
      'kharvium',
      'cobaltite',
      'grain',
      'vegetables',
      'water',
    ],
  },
  {
    locationId: 'tutorial-mining-colony',
    subtitle: 'Abbaukolonie',
    economy: 'Rohstoffe und Erzumschlag',
    population: '18.000',
    security: 'medium',
    produces: ['ferrite', 'silicite', 'carbon', 'sulfur', 'cuprium', 'kharvium', 'cobaltite'],
    needs: [
      'grain',
      'vegetables',
      'water',
      'machine-parts',
      'tools',
      'spare-parts',
      'synthetic-fuel',
    ],
  },
  {
    locationId: 'tutorial-station',
    subtitle: 'Versorgungshafen',
    economy: 'Transit und Versorgung',
    population: '2.400',
    security: 'high',
    produces: ['synthetic-fuel', 'coolant'],
    needs: ['grain', 'water', 'spare-parts', 'electronics'],
  },
  {
    locationId: 'tutorial-prison',
    subtitle: 'Gefängnisstation',
    economy: 'Versorgung der Haftanstalt',
    population: 'Nicht öffentlich',
    security: 'high',
    produces: [],
    needs: ['grain', 'water', 'medical'],
  },
];

export const tutorialPorts = profiles.map(makePort);
export function tutorialPortByLocationId(id: string) {
  return tutorialPorts.find((port) => port.locationId === id) ?? null;
}
