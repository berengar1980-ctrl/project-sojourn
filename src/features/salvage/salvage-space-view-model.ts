import type { ShipInsignia } from '../../core/ship-insignia';
import {
  isLogisticsDepotId,
  type DepotDeliveryQuote,
  type DepotTransferProgress,
} from '../../core/logistics-depot';
import type { LocalAsteroid } from '../../core/local-space-types';
import type { HullScar } from '../../core/hull-scars';
import type { ManeuveringShipControls } from '../../core/physical-ship-state';
import type { ParallelNativeDuelSnapshot } from '../../systems/combat/parallel-native-duels';
import type { SecurityDroneSnapshot } from '../../systems/operations/asteroid-security-drone';
import type { DistressRammingState } from '../../systems/salvage/distress-ramming-physics';
import type { DistressTowState } from '../../systems/salvage/distress-tow-physics';
import type { StrategicCombatSnapshot } from '../../systems/combat/strategic-combat-service';
import { wreckCanBoard, wreckDefenderCount } from '../../systems/salvage/salvage-boarding-rules';
import type { PlayerEconomyState } from '../../core/economy-types';
import type { ShieldImpactEffect } from '../../core/shield-types';
import type {
  SalvageLocalSpaceSnapshot,
  SalvageContainerVariant,
  SalvageDebris,
  SalvageDebrisVariant,
  SalvageSection,
  SalvageSectionVariant,
  CombatWreckVariant,
  SalvageWreckKind,
  SectorSalvageEvent,
} from '../../core/salvage-types';
import type { LooseShipComponent, ShipDefinition, ShipHardpoints } from '../../core/ship-types';
import type { WorldPoint } from '../../core/world-types';
import { economyResourceById } from '../../data/economy/economy-resources';
import { getShipComponent } from '../../systems/ships';

export interface SalvageResourceView {
  readonly resourceId: string;
  readonly name: string;
  readonly remaining: number;
  readonly initial: number;
}

export interface SalvageComponentView {
  readonly componentId: string;
  readonly name: string;
  readonly tier: number;
  readonly cargoTons: number;
  readonly chancePercent: number;
  readonly status: 'available' | 'recovered' | 'destroyed';
}

export interface SalvageWreckView {
  readonly relicRole?: 'recorder' | 'vault';
  readonly id: string;
  readonly name: string;
  readonly kind: SalvageWreckKind;
  readonly kindLabel: string;
  readonly position: WorldPoint;
  readonly radius: number;
  readonly rotation: number;
  readonly containerVariant?: SalvageContainerVariant;
  readonly debrisVariant?: SalvageDebrisVariant;
  readonly sectionVariant?: SalvageSectionVariant;
  readonly combatWreckVariant?: CombatWreckVariant | undefined;
  readonly effectSeed?: number;
  readonly rotation3d?: Readonly<{ x: number; y: number; z: number }>;
  readonly integrity: number;
  readonly quality: number;
  readonly qualityLabel: string;
  readonly inspected: boolean;
  readonly boardingCleared: boolean;
  readonly boardingHostilesRemaining: number;
  readonly boardingAttempts: number;
  readonly boardable: boolean;
  readonly scanLevel: 'unscanned' | 'surveyed' | 'analyzed';
  readonly depleted: boolean;
  readonly componentSignal: boolean;
  readonly component: SalvageComponentView | null;
  readonly resources: readonly SalvageResourceView[];
  readonly isSelected: boolean;
  readonly isWorkTarget: boolean;
}

export interface SalvageNpcShipView extends Partial<ManeuveringShipControls> {
  readonly insignia?: ShipInsignia;
  readonly pirateMark?: 'broken-spear' | 'black-tide';
  readonly id: string;
  readonly name: string;
  readonly position: WorldPoint;
  readonly headingRadians: number;
  readonly speed: number;
  readonly phase: 'entering' | 'approaching' | 'scanning' | 'salvaging' | 'exiting';
  readonly targetWreckId: string | null;
  readonly salvageActive: boolean;
  readonly scanProgress: number;
  readonly depotTransfer?: DepotTransferProgress;
  readonly nominalLengthMeters: number;
  readonly spriteUrl: string;
  readonly spriteAspectRatio: number;
  readonly hardpoints: ShipHardpoints;
  readonly isSelected?: boolean;
}

export interface SalvageShipView extends Partial<ManeuveringShipControls> {
  readonly insignia?: ShipInsignia;
  readonly hullScars?: readonly HullScar[];
  readonly hullHp?: number;
  readonly hullMaxHp?: number;
  readonly velocity?: WorldPoint;
  readonly position: WorldPoint;
  readonly headingRadians: number;
  readonly turnRateRadiansPerSecond: number;
  readonly angularThrust: number;
  readonly lateralThrust: number;
  readonly speed: number;
  readonly nominalLengthMeters: number;
  readonly spriteUrl: string;
  readonly spriteAspectRatio: number;
  readonly hardpoints: ShipHardpoints;
}

export interface SalvageCargoView {
  readonly resourceId: string;
  readonly name: string;
  readonly amount: number;
}

export interface SalvageLooseComponentView {
  readonly uid: string;
  readonly name: string;
  readonly tier: number;
  readonly cargoTons: number;
}

export interface SalvageSpaceViewModel {
  readonly title: string;
  readonly depotDelivery?: DepotDeliveryQuote;
  readonly depotTransfer?: DepotTransferProgress;
  readonly depotTransferMessage?: string;
  readonly backgroundSeed: number;
  readonly width: number;
  readonly height: number;
  readonly ship: SalvageShipView;
  readonly shieldImpacts: readonly ShieldImpactEffect[];
  readonly npcShips: readonly SalvageNpcShipView[];
  readonly fleet?: ParallelNativeDuelSnapshot | null;
  readonly npcCombats?: readonly StrategicCombatSnapshot[];
  readonly securityDrone?: SecurityDroneSnapshot;
  readonly wrecks: readonly SalvageWreckView[];
  readonly debris: readonly SalvageDebris[];
  readonly nativeAsteroids?: readonly LocalAsteroid[];
  readonly sections: readonly SalvageSection[];
  readonly selectedWreck: SalvageWreckView | null;
  readonly wreckClaimOwners: Readonly<Record<string, string>>;
  readonly navigationTarget: WorldPoint | null;
  readonly navigationRoute: readonly WorldPoint[];
  readonly phase: SalvageLocalSpaceSnapshot['phase'];
  readonly operationProgress: number | null;
  readonly longRangeScanProgress: number | null;
  readonly activeResourceId: string | null;
  readonly salvageAvailable: boolean;
  readonly scanAvailable: boolean;
  readonly cargoCapacityTons: number;
  readonly cargoUsedTons: number;
  readonly cargoResources: readonly SalvageCargoView[];
  readonly looseComponents: readonly SalvageLooseComponentView[];
  readonly lastRecovery: SalvageLocalSpaceSnapshot['lastRecovery'];
  readonly recoverySerial: number;
  readonly lastComponentRecovery: SalvageLocalSpaceSnapshot['lastComponentRecovery'];
  readonly componentRecoverySerial: number;
  readonly salvageEvent: SalvageLocalSpaceSnapshot['salvageEvent'];
  readonly salvageEventRecoverySeconds: number;
  readonly lastEventResolution: SalvageLocalSpaceSnapshot['lastEventResolution'];
  readonly eventResolutionSerial: number;
  readonly combat: StrategicCombatSnapshot | null;
  readonly rescue?: {
    readonly oxygen: number;
    readonly progress: number;
    readonly status: string;
    readonly range: number;
    readonly distance: number;
    readonly recovered: boolean;
  };
  readonly sectorEvent: SectorSalvageEvent | null;
  readonly distressTow: DistressTowState | null;
  readonly distressRamming: DistressRammingState | null;
  readonly distressRepairing: boolean;
}

function wreckKindLabel(kind: SalvageWreckKind): string {
  return {
    freighter: 'FRACHTERWRACK',
    miner: 'MINENWRACK',
    salvager: 'BERGUNGSWRACK',
    patrol: 'PATROUILLENWRACK',
  }[kind];
}

function qualityLabel(quality: number): string {
  if (quality >= 3) return 'SEHR GUT';
  if (quality >= 2) return 'GUT';
  return 'MÄSSIG';
}

function cargoView(player: Pick<PlayerEconomyState, 'cargo'>): readonly SalvageCargoView[] {
  return Object.entries(player.cargo)
    .filter(([, lot]) => lot.qty > 0)
    .map(([resourceId, lot]) => ({
      resourceId,
      name: economyResourceById(resourceId)?.name ?? resourceId,
      amount: lot.qty,
    }))
    .sort((first, second) => first.name.localeCompare(second.name));
}

function salvageWreckKindLabel(
  wreck: SalvageLocalSpaceSnapshot['field']['wrecks'][number]
): string {
  if (isLogisticsDepotId(wreck.id)) return 'LOGISTIKDEPOT';
  if (wreck.inspected && wreck.relicRole === 'recorder') return 'FLUGSCHREIBER GELESEN';
  return wreck.combatWreckVariant
    ? 'KAMPFWRACK'
    : wreck.sectionVariant
      ? 'SCHIFFSSEKTION'
      : wreck.debrisVariant
        ? 'SCHIFFSFRAGMENT'
        : wreck.containerVariant
          ? {
              standard: 'FRACHTCONTAINER',
              damaged: 'BESCHÄDIGTER CONTAINER',
              tank: 'TANKMODUL',
            }[wreck.containerVariant]
          : wreckKindLabel(wreck.kind);
}

function wreckBoardingAttempts(
  wreck: SalvageLocalSpaceSnapshot['field']['wrecks'][number]
): number {
  return wreck.boardingAttempts ?? 0;
}

function wreckDepleted(wreck: SalvageLocalSpaceSnapshot['field']['wrecks'][number]): boolean {
  return (
    !wreck.relicRole &&
    !isLogisticsDepotId(wreck.id) &&
    wreck.resources.every((entry) => entry.remainingAmount <= 0)
  );
}

function missionRole(wreck: SalvageLocalSpaceSnapshot['field']['wrecks'][number]) {
  return wreck.relicRole ? { relicRole: wreck.relicRole } : {};
}

function componentReadable(
  snapshot: SalvageLocalSpaceSnapshot,
  wreck: SalvageLocalSpaceSnapshot['field']['wrecks'][number]
): boolean {
  return (
    wreck.inspected &&
    (wreck.relicRole !== 'vault' ||
      wreck.componentStatus !== 'available' ||
      snapshot.componentRecoveryChances[wreck.id] !== undefined)
  );
}
function wreckViews(snapshot: SalvageLocalSpaceSnapshot): readonly SalvageWreckView[] {
  return snapshot.field.wrecks.map((wreck): SalvageWreckView => {
    const readable = componentReadable(snapshot, wreck);
    const componentDefinition =
      wreck.component === null
        ? null
        : getShipComponent(wreck.component.type, wreck.component.componentId);
    return {
      id: wreck.id,
      ...missionRole(wreck),
      name: wreck.name,
      kind: wreck.kind,
      kindLabel: salvageWreckKindLabel(wreck),
      position: wreck.position,
      radius: wreck.radius,
      rotation: wreck.rotation,
      ...(wreck.containerVariant ? { containerVariant: wreck.containerVariant } : {}),
      ...(wreck.debrisVariant ? { debrisVariant: wreck.debrisVariant } : {}),
      ...(wreck.sectionVariant ? { sectionVariant: wreck.sectionVariant } : {}),
      combatWreckVariant: wreck.combatWreckVariant,
      ...(wreck.effectSeed !== undefined ? { effectSeed: wreck.effectSeed } : {}),
      ...(wreck.rotation3d ? { rotation3d: wreck.rotation3d } : {}),
      integrity: wreck.integrity,
      quality: wreck.quality,
      qualityLabel: qualityLabel(wreck.quality),
      inspected: wreck.inspected,
      boardingCleared: wreck.boardingCleared === true,
      boardingHostilesRemaining: wreckDefenderCount(wreck),
      boardingAttempts: wreckBoardingAttempts(wreck),
      boardable: wreckCanBoard(wreck),
      scanLevel: wreck.inspected ? 'analyzed' : (wreck.scanLevel ?? 'unscanned'),
      depleted: wreckDepleted(wreck),
      componentSignal: readable && wreck.component !== null,
      component:
        readable && wreck.component
          ? {
              componentId: wreck.component.componentId,
              name: componentDefinition?.name ?? wreck.component.componentId,
              tier: componentDefinition?.tier ?? wreck.quality,
              cargoTons: wreck.component.cargoTons,
              chancePercent: snapshot.componentRecoveryChances[wreck.id] ?? 0,
              status:
                wreck.componentStatus === 'recovered' || wreck.componentStatus === 'destroyed'
                  ? wreck.componentStatus
                  : 'available',
            }
          : null,
      resources: wreck.inspected
        ? wreck.resources.map((entry) => ({
            resourceId: entry.resourceId,
            name: economyResourceById(entry.resourceId)?.name ?? entry.resourceId,
            remaining: entry.remainingAmount,
            initial: entry.initialAmount,
          }))
        : [],
      isSelected: wreck.id === snapshot.selectedWreckId,
      isWorkTarget: wreck.id === snapshot.workTargetId,
    };
  });
}

function shipView(
  snapshot: SalvageLocalSpaceSnapshot,
  ship: ShipDefinition,
  combat: StrategicCombatSnapshot | null
): SalvageShipView {
  const hull = snapshot.hull ?? { currentHp: 1, maxHp: 1, scars: [] };
  return {
    position: combat?.attacker.position ?? snapshot.ship.position,
    headingRadians: combat?.attacker.headingRadians ?? snapshot.ship.headingRadians,
    turnRateRadiansPerSecond: snapshot.ship.turnRateRadiansPerSecond,
    angularThrust: snapshot.ship.angularThrust,
    lateralThrust: snapshot.ship.lateralThrust,
    longitudinalThrust: snapshot.ship.longitudinalThrust,
    ...(snapshot.ship.cruiseThrust ? { cruiseThrust: true } : {}),
    ...(snapshot.ship.lateralCruiseThrust
      ? { lateralCruiseThrust: snapshot.ship.lateralCruiseThrust }
      : {}),
    ...(snapshot.ship.rcsOnly ? { rcsOnly: true } : {}),
    speed: combat?.attacker.speed ?? snapshot.ship.speed,
    hullScars: combat?.attacker.hullScars ?? hull.scars ?? [],
    hullHp: combat?.attacker.hullHp ?? hull.currentHp,
    hullMaxHp: combat?.attacker.hullMaxHp ?? hull.maxHp,
    velocity: combat?.attacker.velocity ?? snapshot.ship.velocity,
    nominalLengthMeters: ship.nominalLengthMeters,
    spriteUrl: ship.sprite.assetUrl,
    spriteAspectRatio: ship.sprite.widthPx / ship.sprite.heightPx,
    hardpoints: ship.sprite.hardpoints,
  };
}

function npcShipViews(
  npcShips: readonly SalvageNpcShipView[],
  selectedNpcId: string | null,
  combat: StrategicCombatSnapshot | null
): readonly SalvageNpcShipView[] {
  return npcShips.map((npc) => {
    return {
      ...npc,
      ...(combat?.defender.id === npc.id && {
        position: combat.defender.position,
        headingRadians: combat.defender.headingRadians,
        speed: combat.defender.speed,
      }),
      isSelected: npc.id === (selectedNpcId ?? combat?.defender.id ?? null),
    };
  });
}

export function createSalvageSpaceViewModel(
  snapshot: SalvageLocalSpaceSnapshot,
  ship: ShipDefinition,
  player: Pick<PlayerEconomyState, 'cargo'>,
  looseComponents: readonly LooseShipComponent[],
  title: string,
  npcShips: readonly SalvageNpcShipView[] = [],
  selectedNpcId: string | null = null,
  combat: StrategicCombatSnapshot | null = null,
  sectorEvent: SectorSalvageEvent | null = null,
  distressTow: DistressTowState | null = null,
  distressRamming: DistressRammingState | null = null,
  distressRepairing = false
): SalvageSpaceViewModel {
  const wrecks = wreckViews(snapshot);
  const cargoResources = cargoView(player);
  return {
    wreckClaimOwners: {},
    title,
    backgroundSeed: snapshot.field.seed,
    width: snapshot.field.width,
    height: snapshot.field.height,
    ship: {
      ...shipView(snapshot, ship, combat),
      ...(ship.insignia ? { insignia: ship.insignia } : {}),
    },
    shieldImpacts: snapshot.shieldImpacts ?? [],
    npcShips: npcShipViews(npcShips, selectedNpcId, combat),
    wrecks,
    debris: snapshot.field.debris ?? [],
    ...(snapshot.field.nativeAsteroids ? { nativeAsteroids: snapshot.field.nativeAsteroids } : {}),
    sections: snapshot.field.sections ?? [],
    selectedWreck: wrecks.find((wreck) => wreck.isSelected) ?? null,
    navigationTarget: snapshot.navigationTarget,
    navigationRoute: snapshot.navigationRoute,
    phase: snapshot.phase,
    operationProgress: snapshot.operationProgress,
    longRangeScanProgress: snapshot.longRangeScanProgress ?? null,
    activeResourceId: snapshot.activeResourceId,
    salvageAvailable: snapshot.salvageAvailable,
    scanAvailable: snapshot.scanAvailable ?? true,
    cargoCapacityTons: snapshot.cargoCapacityTons,
    cargoUsedTons:
      cargoResources.reduce((sum, entry) => sum + entry.amount, 0) +
      looseComponents.reduce((sum, component) => sum + component.cargoTons, 0),
    cargoResources,
    looseComponents: looseComponents.map((component) => ({
      uid: component.uid,
      name: component.name,
      tier: component.tier,
      cargoTons: component.cargoTons,
    })),
    lastRecovery: snapshot.lastRecovery,
    recoverySerial: snapshot.recoverySerial,
    lastComponentRecovery: snapshot.lastComponentRecovery,
    componentRecoverySerial: snapshot.componentRecoverySerial,
    salvageEvent: snapshot.salvageEvent,
    salvageEventRecoverySeconds: snapshot.salvageEventRecoverySeconds,
    lastEventResolution: snapshot.lastEventResolution,
    eventResolutionSerial: snapshot.eventResolutionSerial,
    combat,
    sectorEvent,
    distressTow,
    distressRamming,
    distressRepairing,
  };
}
