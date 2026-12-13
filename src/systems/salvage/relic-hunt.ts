import type {
  SalvageField,
  SalvageWreck,
  SalvageComponentCandidate,
  SectorSalvageEvent,
} from '../../core/salvage-types';
import { createMulberryRandom } from '../../core/seeded-random';
import { SHIP_COMPONENT_CATALOG } from '../../data/ships/ship-component-catalog';
import { createSpecialSalvageComponentId } from '../ships/ship-component-service';
import { looseComponentCargoTons } from '../ships/ship-component-inventory-service';
import { generateSalvageField } from './salvage-field-generator';

function relicModule(random: () => number): SalvageComponentCandidate {
  const types = ['reactor', 'engine', 'shield', 'tractor', 'salvage'] as const;
  const type = types[Math.floor(random() * types.length)]!;
  const choices = SHIP_COMPONENT_CATALOG[type]!.filter(
    (base) => !base.baseId && base.tier >= 3 && base.tier <= 5
  );
  const base = choices[Math.floor(random() * choices.length)]!;
  const componentId = createSpecialSalvageComponentId(
    type,
    base.id,
    'performance',
    20 + Math.floor(random() * 6)
  );
  if (!componentId) throw new Error('Invalid archive component ' + base.id);
  return {
    type,
    componentId,
    cargoTons: looseComponentCargoTons(base.tier),
    recoveryDifficulty: 60,
  };
}

export function createRelicField(event: SectorSalvageEvent): SalvageField {
  const field = generateSalvageField(event.id, event.fieldSeed, 1);
  const random = createMulberryRandom(event.fieldSeed ^ 0x7ad31);
  const sections = field.wrecks.filter((w) => w.sectionVariant);
  const archive = sections[Math.floor(random() * sections.length)]!;
  const containers = field.wrecks.filter((w) => w.containerVariant);
  const recorders = new Set<SalvageWreck>();
  for (let i = 0; i < 3; i++)
    recorders.add(containers.splice(Math.floor(random() * containers.length), 1)[0]!);
  // All bodies keep the native geometry and motion. No disposable mission stock.
  for (const [index, body] of field.wrecks.entries()) {
    const wreck: SalvageWreck = {
      ...body,
      boardingHostiles: 0,
      resources: [],
      component: null,
      componentStatus: 'none',
    };
    if (body === archive)
      field.wrecks[index] = {
        ...wreck,
        relicRole: 'vault',
        component: relicModule(random),
        componentStatus: 'available',
      };
    else if (recorders.has(body))
      field.wrecks[index] = { ...wreck, relicRole: 'recorder', name: 'Flugschreiber' };
    else field.wrecks[index] = wreck;
  }
  return field;
}

export function decodedRecorders(
  wrecks: readonly Pick<SalvageWreck, 'relicRole' | 'inspected'>[]
): number {
  return wrecks.filter((w) => w.relicRole === 'recorder' && w.inspected).length;
}
