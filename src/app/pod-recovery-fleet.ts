import { FACTION_INSIGNIAS, INSIGNIA_COUNT, validateTeamInsignias } from '../core/ship-insignia';
import type { SalvageField } from '../core/salvage-types';
import { clearCombatSpawn } from '../systems/combat/combat-field-spawns';
import { salvageFieldCombatArena } from '../systems/combat/field-combat-arena';
import { createMulberryRandom } from '../core/seeded-random';
import { getNpcShipDefinitions } from '../systems/ships';
import { createDuelField, DUEL_MAPS } from '../systems/combat/duel-arena-presets';
import {
  createParallelNativeDuels,
  type NativeDuelShip,
  type ParallelNativeDuels,
} from '../systems/combat/parallel-native-duels';
import type { StrategicCombatantSetup } from '../systems/combat/strategic-combat-types';
import { duelCombatant } from '../ui/start/duel-combatant-setup';
import { randomFleetDraft } from '../ui/start/fleet-scenario-roster';

// Readable warm/cool pairs keep the two fleets distinct even at small zoom levels.
const FLEET_COLOR_PAIRS = [
  ['#f6b94e', '#55c9ef'],
  ['#ee745b', '#68dbb3'],
  ['#dc91f2', '#d2e86a'],
  ['#f6a66f', '#92a7ff'],
  ['#f08db1', '#69d6dd'],
] as const;

function podRecoveryInsignias(seed: number) {
  // Independent visual stream: never consume the hull/loadout RNG.
  const random = createMulberryRandom(seed ^ 0x2d99c36b);
  const reserved = new Set<number>(Object.values(FACTION_INSIGNIAS).map((mark) => mark.symbol));
  const symbols = Array.from({ length: INSIGNIA_COUNT }, (_, symbol) => symbol).filter(
    (symbol) => !reserved.has(symbol)
  );
  const first = symbols.splice(Math.floor(random() * symbols.length), 1)[0]!;
  const second = symbols[Math.floor(random() * symbols.length)]!;
  const colors = FLEET_COLOR_PAIRS[Math.floor(random() * FLEET_COLOR_PAIRS.length)]!;
  const swap = random() < 0.5;
  return validateTeamInsignias([
    { symbol: first, color: colors[swap ? 1 : 0] },
    { symbol: second, color: colors[swap ? 0 : 1] },
  ]);
}

export function podRecoveryRoster(seed: number): NativeDuelShip[] {
  const random = createMulberryRandom(seed);
  const hulls = getNpcShipDefinitions('patrol');
  const insignias = podRecoveryInsignias(seed);
  return ['a', 'b'].flatMap((team, teamIndex) => {
    const available = [...hulls];
    return Array.from({ length: team === 'a' ? 5 : 6 }, (_, i) => {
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
          insignia: insignias[teamIndex]!,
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
const GUARD_OFFSET = 220;
const GUARD_RANGE = 600;
const GUARD_LEASH = 800;

export function createPodRecoveryBattle(
  field: SalvageField,
  recovery: StrategicCombatantSetup
): ParallelNativeDuels {
  const roster = podRecoveryRoster(field.seed);
  const guard = roster.at(-1)!;
  const arena = salvageFieldCombatArena(field);
  const podId = 'pod-' + field.sourceLocationId;
  const pod = field.wrecks.find((wreck) => wreck.id === podId)!;
  const guardStart = clearCombatSpawn(arena, {
    x: pod.position.x + GUARD_OFFSET,
    y: pod.position.y,
  });
  const offset = { x: guardStart.x - pod.position.x, y: guardStart.y - pod.position.y };
  const station = () => {
    const current = fleet.duels[0]!.getArena().asteroids?.find((body) => body.id === podId);
    return current
      ? {
          x: Math.max(50, Math.min(arena.width - 50, current.position.x + offset.x)),
          y: Math.max(50, Math.min(arena.height - 50, current.position.y + offset.y)),
        }
      : undefined;
  };
  const defenders = new Set(roster.filter((ship) => ship.team === 'b').map((ship) => ship.id));
  const fleet: ParallelNativeDuels = createParallelNativeDuels(
    [
      ...roster.slice(0, -1),
      { ...guard, position: guardStart },
      { id: recovery.id, team: 'a', setup: recovery },
    ],
    arena,
    field.seed,
    undefined,
    undefined,
    undefined,
    {
      externalTargetId: recovery.id,
      priorityTargetId: (id) => (defenders.has(id) ? recovery.id : undefined),
      stationTarget(id) {
        if (id !== guard.id) return undefined;
        const target = fleet.getActor(recovery.id);
        const watcher = fleet.getActor(guard.id);
        const post = station();
        if (!post || !target || !watcher) return undefined;
        const distance = Math.hypot(
          target.position.x - (post.x - offset.x),
          target.position.y - (post.y - offset.y)
        );
        const guardDistance = Math.hypot(watcher.position.x - post.x, watcher.position.y - post.y);
        return distance > GUARD_RANGE || guardDistance > GUARD_LEASH ? post : undefined;
      },
    }
  );
  return fleet;
}
