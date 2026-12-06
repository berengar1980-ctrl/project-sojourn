import { isLogisticsDepotId, npcDepotVisitActive } from '../core/logistics-depot';
import type { WreckRecoveryArgs } from './game-controller-salvage-claims';
import type { WreckClaimRegistry } from '../systems/operations/wreck-claim-registry';
import { npcOperationalRoleAllowed } from '../systems/operations/ship-operation-permissions';
import type { SalvageField, SectorSalvageEvent } from '../core/salvage-types';
import type { ShipDefinition } from '../core/ship-types';
import type { WorldLocation, WorldPoint } from '../core/world-types';
import type { SectorNpcState } from '../core/npc-types';
import { refreshNpcIndex } from '../systems/npcs/npc-sector-types';
import type { SalvageEconomyService } from '../systems/economy/salvage-economy-service';
import type { NpcEconomyService } from '../systems/economy/npc-economy-service';
import {
  createNpcLocalSalvageService,
  type NpcLocalSalvageService,
} from '../systems/npcs/npc-local-salvage-service';
import type { SalvageLocalSpaceService } from '../systems/salvage/salvage-local-space-service';
import { fieldTrafficObstacles } from '../systems/navigation/field-traffic-obstacles';
import {
  bindLiveFieldShips,
  collectLiveFieldShips,
  type FieldTrafficSource,
} from './game-controller-field-traffic';

interface SalvageNpcRuntimeOptions {
  readonly location: WorldLocation;
  readonly spawnPositions?: ReadonlyMap<string, WorldPoint>;
  readonly sectorNpcs: readonly SectorNpcState[];
  readonly npcEconomy: NpcEconomyService;
  readonly economy?: SalvageEconomyService;
  readonly ship?: ShipDefinition;
  readonly isCombatActive?: () => boolean;
  readonly sectorEvent?: SectorSalvageEvent | null;
  readonly wreckClaims: WreckClaimRegistry;
  readonly getCurrentDay: () => number;
  readonly onClaimRecovery?: (...args: WreckRecoveryArgs) => void;
}

interface SharedSalvageRuntime {
  readonly runtime: NpcLocalSalvageService;
  readonly binding: {
    player:
      | {
          ship: ShipDefinition;
          service: SalvageLocalSpaceService;
          fixed: () => boolean;
          managedWreckId: string | undefined;
        }
      | undefined;
    sceneTraffic: FieldTrafficSource | undefined;
    backgroundTraffic: FieldTrafficSource | undefined;
    onClaimRecovery: SalvageNpcRuntimeOptions['onClaimRecovery'];
  };
}

const runtimes = new WeakMap<SalvageField, SharedSalvageRuntime>();

export function hasNpcSalvageRuntime(field: SalvageField): boolean {
  return runtimes.has(field);
}

export function detachNpcSalvagePlayer(field: SalvageField): void {
  const entry = runtimes.get(field);
  if (!entry) return;
  entry.binding.player = undefined;
  entry.binding.sceneTraffic = undefined;
}

/** Scene sources override background sources only while the scene owns the player. */
export function bindSalvageArmedTraffic(
  field: SalvageField,
  source: FieldTrafficSource,
  scene = false
): void {
  const binding = runtimes.get(field)?.binding;
  if (!binding) return;
  if (scene) binding.sceneTraffic = source;
  else binding.backgroundTraffic = source;
}

function salvagePlayerBinding(
  options: SalvageNpcRuntimeOptions,
  field: SalvageField,
  service?: SalvageLocalSpaceService
): SharedSalvageRuntime['binding']['player'] {
  if (!service || !options.ship) return undefined;
  return {
    ship: options.ship,
    service,
    fixed: () => Boolean(options.isCombatActive?.()),
    managedWreckId:
      options.sectorEvent?.type === 'distress-rescue' ? field.wrecks[0]?.id : undefined,
  };
}

/** Reuse worker positions, targets and timers across scene entry and exit. */
export function createNpcSalvageRuntime(
  options: SalvageNpcRuntimeOptions,
  field: SalvageField,
  service?: SalvageLocalSpaceService
): NpcLocalSalvageService {
  const existing = runtimes.get(field);
  const player = salvagePlayerBinding(options, field, service);
  if (existing) {
    if (player) existing.binding.player = player;
    if (options.onClaimRecovery) existing.binding.onClaimRecovery = options.onClaimRecovery;
    return existing.runtime;
  }
  const binding: SharedSalvageRuntime['binding'] = {
    player,
    sceneTraffic: undefined,
    backgroundTraffic: undefined,
    onClaimRecovery: options.onClaimRecovery,
  };
  const depot = isLogisticsDepotId(options.location.id)
    ? options.npcEconomy.depotLogistics
    : undefined;
  const runtime: NpcLocalSalvageService = createNpcLocalSalvageService({
    locationId: options.location.id,
    field,
    ...(depot
      ? {
          depotTransfer: (npc: SectorNpcState) =>
            depot.transferAtDepot(npc, options.getCurrentDay()),
        }
      : {}),
    getTrafficObstacles: (id) => fieldTrafficObstacles(field, id),
    initialPosition: (id) => options.spawnPositions?.get(id),
    initialWorkers: options.wreckClaims.workerCheckpoint(field),
    onWreckEventResolved: (wreck, result) =>
      options.economy?.reconcileWreckEvent?.(field, wreck, result) ?? result,
    get salvagers() {
      return options.sectorNpcs.filter((npc) =>
        depot
          ? npc.locationId === options.location.id && npcDepotVisitActive(npc)
          : npcOperationalRoleAllowed(npc, 'salvage') && npc.workLocationId === options.location.id
      );
    },
    canWorkWreck: (_npc, wreck) => {
      if (wreck.boardingHostiles && !wreck.boardingCleared) return false;
      return true;
    },
    registerWreck: (npc, wreck) => {
      if (wreck.combatWreckVariant) return true;
      const claim = options.wreckClaims.claim(field.id, wreck.id, options.getCurrentDay());
      if (claim) return true;
      const result = options.wreckClaims.register(
        field,
        wreck,
        npc.id,
        options.getCurrentDay(),
        npc.credits
      );
      if (!result.ok) return false;
      npc.credits -= result.fee;
      return true;
    },
    onRecovered: (npc, wreck, value) => {
      const claim = options.wreckClaims.claim(field.id, wreck.id, options.getCurrentDay());
      if (!claim || claim.ownerId === npc.id) return;
      const intruder = runtime.ships.find((ship) => ship.npcId === npc.id);
      if (!intruder) return;
      const ownerPosition =
        claim.ownerId === 'player'
          ? binding.player?.service.getSnapshot().ship.position
          : runtime.ships.find((ship) => ship.npcId === claim.ownerId)?.position;
      binding.onClaimRecovery?.(field, wreck.id, npc.id, value, intruder.position, ownerPosition);
    },
    recover: (npc, resourceId, requested, sourceId) =>
      options.npcEconomy.salvageLocal(npc, resourceId, requested, sourceId),
    depart: (npc) =>
      depot ? depot.finishDepotVisit(npc) : options.npcEconomy.dispatchLoadedWorker(npc),
    get playerShip() {
      return binding.player?.ship;
    },
    getPlayerShipState: () => binding.player?.service.getSnapshot().ship,
    getPlayerManagedWreckId: () => binding.player?.managedWreckId,
    getPlayerShieldActive: () => (binding.player?.service.getSnapshot().shield?.currentHp ?? 1) > 0,
    onPlayerShieldContact: (normal, overlap) =>
      binding.player?.service.recordShipShieldContact(normal, overlap),
  });
  runtimes.set(field, { runtime, binding });
  bindSalvageRuntimeTraffic(options, field, runtime, binding);
  return runtime;
}

function bindSalvageRuntimeTraffic(
  options: SalvageNpcRuntimeOptions,
  field: SalvageField,
  runtime: NpcLocalSalvageService,
  binding: SharedSalvageRuntime['binding']
): void {
  const index = new Map<string, SectorNpcState>();
  bindLiveFieldShips(field, () => {
    const byId = refreshNpcIndex(options.sectorNpcs, index);
    const activePlayer = binding.player;
    return collectLiveFieldShips(
      field.sourceLocationId,
      byId,
      (add) => {
        for (const ship of runtime.ships) add(ship.npcId, ship);
        (binding.sceneTraffic ?? binding.backgroundTraffic)?.(add);
      },
      activePlayer
        ? {
            ship: activePlayer.ship,
            pose: activePlayer.service.getSnapshot().ship,
            shieldActive: (activePlayer.service.getSnapshot().shield?.currentHp ?? 1) > 0,
            fixed: activePlayer.fixed(),
          }
        : undefined,
      field
    );
  });
}
