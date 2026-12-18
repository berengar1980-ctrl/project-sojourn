import { FACTION_INSIGNIAS } from '../core/ship-insignia';
import type { SalvageField } from '../core/salvage-types';
import { clearCombatSpawn } from '../systems/combat/combat-field-spawns';
import { salvageFieldCombatArena } from '../systems/combat/field-combat-arena';
import { createMulberryRandom } from '../core/seeded-random';
import { getNpcShipDefinitions } from '../systems/ships';
import { createDuelField, DUEL_MAPS } from '../systems/combat/duel-arena-presets';
import {
  createParallelNativeDuels,
  type NativeDuelShip,
} from '../systems/combat/parallel-native-duels';
import { duelCombatant } from '../ui/start/duel-combatant-setup';
import { randomFleetDraft } from '../ui/start/fleet-scenario-roster';

export function podRecoveryRoster(seed: number): NativeDuelShip[] {
  const random = createMulberryRandom(seed);
  const hulls = getNpcShipDefinitions('patrol');
  return ['a', 'b'].flatMap((team) => {
    const available = [...hulls];
    return Array.from({ length: 6 }, (_, i) => {
      const [hull] = available.splice(Math.floor(random() * available.length), 1);
      if (!hull) throw new Error('Insufficient hull variants for rescue battle');
      const draft = randomFleetDraft(hull, random);
      const id = 'rescue-' + seed + '-' + team + '-' + i;
      const name = (team === 'a' ? 'Veylan' : 'Mercator') + ' ' + (i + 1);
      return {
        id,
        team,
        setup: {
          ...duelCombatant(i, draft, hull),
          id,
          name,
          insignia: FACTION_INSIGNIAS[team === 'a' ? 'veylan' : 'mercator'],
        },
      };
    });
  });
}

export function createPodField(seed: number, locationId: string) {
  const maps = DUEL_MAPS.filter((map) => map.id !== 'empty');
  const map = maps[Math.floor(createMulberryRandom(seed ^ 0x7d13)() * maps.length)]!;
  const field = createDuelField(map.id, seed, locationId);
  const { width, height } = field.arena;
  const scene: SalvageField = field.salvage ?? {
    id: 'sector-event-field-' + locationId,
    sourceLocationId: locationId,
    seed,
    width,
    height,
    wrecks: [],
    nativeAsteroids: field.mining!.asteroids,
  };
  // The generated scrap provides cover only. Never fund disposable mission loot from the market.
  for (const [index, wreck] of scene.wrecks.entries()) {
    scene.wrecks[index] = {
      ...wreck,
      resources: [],
      component: null,
      componentStatus: 'none',
      boardingHostiles: 0,
    };
  }
  const position = clearCombatSpawn(field.arena, { x: width / 2, y: height / 2 });
  scene.wrecks.unshift({
    id: 'pod-' + locationId,
    name: 'Rettungskapsel',
    position,
    radius: 14,
    kind: 'freighter',
    quality: 1,
    rotation: 0,
    integrity: 100,
    resources: [],
    component: null,
    componentStatus: 'none',
    inspected: true,
    scanLevel: 'analyzed',
    containerVariant: 'standard',
    driftVelocity: { x: seed % 2 ? 4 : -4, y: 3 },
    rotation3d: { x: 0, y: 0, z: 0 },
    spin3d: { x: 0, y: 0, z: 0.1 },
  });
  return { map, field: scene };
}
export function createPodRecoveryBattle(field: SalvageField) {
  return createParallelNativeDuels(
    podRecoveryRoster(field.seed),
    salvageFieldCombatArena(field),
    field.seed
  );
}
