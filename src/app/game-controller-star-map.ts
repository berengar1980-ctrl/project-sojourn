import type { SectorSalvageEvent } from '../core/salvage-types';
import { careerCastMember } from '../core/career-cast';
import { playerPortraitUrl } from '../core/player-profile';
import { npcInsignia } from '../core/ship-insignia';
import { salvageEventLocation } from '../systems/salvage/sector-salvage-event-utils';
import { isLogisticsDepotId } from '../core/logistics-depot';
import { measurePerformance } from '../core/performance-diagnostics';
import { salvageOfferVisible } from '../core/career-access';
import { controllerWorldEvents } from './game-controller-world-events';
import { createTimedMapReportCache } from './game-controller-star-map-report-cache';
import { scanCargoMarkets } from '../systems/economy/cargo-market-scanner';
import type { ShipDefinition } from '../core/ship-types';
import type { SystemLogService } from '../core/system-log-types';
import type { WorldMap, WorldPoint } from '../core/world-types';
import type { CampaignRuntime } from '../systems/campaigns/campaign-runtime';
import type { CampaignEventBus } from '../systems/campaigns/campaign-event-bus';
import { createStarMapViewModel } from '../features/star-map/star-map-view-model';
import type { NavigationService } from '../systems/navigation';
import { sectorSensorContactInfo } from '../systems/scanning/sensor-contact-service';
import { getShipDefinition } from '../systems/ships';
import { createStarMapPanel, type StarMapPanel } from '../ui/map/star-map-panel';
import type { ControllerEconomy } from './game-controller-economy';

function locationHasActivity(
  world: WorldMap,
  locationId: string,
  activity: 'mine' | 'salvage'
): boolean {
  const location = world.locations.find((entry) => entry.id === locationId);
  return Boolean(
    location &&
    (location.activities[activity] || (activity === 'salvage' && isLogisticsDepotId(location.id)))
  );
}

// eslint-disable-next-line max-lines-per-function -- timing wrappers preserve the existing controller callbacks.
export function createControllerStarPanel(options: {
  readonly root: HTMLElement;
  readonly world: () => WorldMap;
  readonly campaigns: CampaignRuntime;
  readonly campaignEvents: CampaignEventBus;
  readonly exitLocationId: () => string | null;
  readonly returnFromCampaignSystem: () => boolean;
  readonly navigation: NavigationService;
  readonly log: SystemLogService;
  readonly getModel: () => ReturnType<typeof createStarMapViewModel>;
  readonly onEnterLocalSpace: () => void;
  readonly onEnterSalvageSpace: () => void;
  readonly onSelectNpc: (id: string) => void;
  readonly onAttackNpc: (id: string) => void;
  readonly onDock: () => void;
  readonly onRequestDepot?: (id: string) => void;
  readonly canStartTravel?: () => boolean;
  readonly onEmergencyRefuel?: () => void;
  readonly startFuelTravel?: () => boolean;
  readonly onRouteSelectionChanged?: () => void;
  readonly onAcceptEvent?: (id: string) => void;
  readonly eventById?: (
    id: string
  ) => { readonly position: { readonly x: number; readonly y: number } } | null;
}): StarMapPanel {
  let panel: StarMapPanel | null = null;
  panel = createStarMapPanel({
    root: options.root,
    model: options.getModel(),
    log: options.log,
    getCampaignJournal: () =>
      options.campaigns.journal(options.navigation.getSnapshot().currentLocationId),
    onCampaignChoice: (id, dialogueId, choiceId) => {
      const nav = options.navigation.getSnapshot();
      if (!nav.currentLocationId || nav.isTravelling) return;
      const dialogue = options.campaigns
        .journal(nav.currentLocationId)
        .find((entry) => entry.id === id)?.dialogue;
      if (
        dialogue?.id !== dialogueId ||
        !dialogue.choices.some((choice) => choice.id === choiceId)
      ) {
        return;
      }
      options.campaignEvents.emit({
        type: 'dialogue.choice',
        campaignId: id,
        dialogueId,
        choiceId,
        locationId: nav.currentLocationId,
      });
      panel?.update(options.getModel());
    },
    onSelectLocation: (id) =>
      measurePerformance('input.select-location', () => {
        options.onRouteSelectionChanged?.();
        options.onSelectNpc('');
        const snapshot = options.navigation.getSnapshot();
        if (snapshot.currentLocationId === id && !snapshot.isTravelling) {
          if (options.exitLocationId() === id) {
            if (options.returnFromCampaignSystem()) panel?.update(options.getModel());
            return;
          }
          if (locationHasActivity(options.world(), id, 'mine')) {
            options.onEnterLocalSpace();
            return;
          }
          if (locationHasActivity(options.world(), id, 'salvage') || options.eventById?.(id)) {
            options.onEnterSalvageSpace();
            return;
          }
        }
        const event = options.eventById?.(id);
        if (event) {
          options.onAcceptEvent?.(id);
          options.navigation.selectPointDestination(id, event.position);
        } else options.navigation.selectDestination(id);
        panel?.update(options.getModel());
      }),
    onSelectNpc: options.onSelectNpc,
    onAttackNpc: options.onAttackNpc,
    onRouteProfileChange: (profile) =>
      measurePerformance('input.route-profile', () => {
        options.onRouteSelectionChanged?.();
        options.navigation.setRouteProfile(profile);
        options.log.write(
          'NAV > ROUTENMODUS ' +
            { fast: 'SCHNELL', balanced: 'AUSGEWOGEN', safe: 'SICHER' }[profile]
        );
        panel?.update(options.getModel());
      }),
    onStartTravel: () =>
      measurePerformance('input.start-travel', () => {
        if (options.startFuelTravel) {
          if (!options.startFuelTravel()) return;
        } else {
          if (options.canStartTravel?.() === false) return;
          options.navigation.startTravel();
        }
        options.log.write('NAV > FLUG GESTARTET');
        panel?.update(options.getModel());
      }),
    onDock: options.onDock,
    onRequestDepot: (id) => {
      options.onRequestDepot?.(id);
      panel?.update(options.getModel());
    },
    ...(options.onEmergencyRefuel ? { onEmergencyRefuel: options.onEmergencyRefuel } : {}),
  });
  return panel;
}

// Expensive report aggregation runs at a slower cadence than ship animation.
const readCargoReport = createTimedMapReportCache<ReturnType<typeof scanCargoMarkets>>(800);
const readWorldEventReport =
  createTimedMapReportCache<ReturnType<typeof controllerWorldEvents>>(800);

function cachedCargoMarketReport(
  economy: ControllerEconomy,
  world: WorldMap,
  shipId: string,
  origin: WorldPoint,
  sensorCrewSkill: number,
  sensorModifier: number,
  saleFeeRate: number
): ReturnType<typeof scanCargoMarkets> {
  const key = [
    world.id,
    economy.situations.currentDay,
    shipId,
    economy.trade.player.credits,
    sensorCrewSkill,
    sensorModifier,
    saleFeeRate,
  ].join('|');
  return readCargoReport(economy, key, () => {
    economy.marketIntel.observeFromSensors(
      world.locations.map((location) => ({
        locationId: location.id,
        position: location.position,
      })),
      origin,
      economy.situations.currentDay,
      sensorCrewSkill,
      sensorModifier
    );
    return scanCargoMarkets({
      player: economy.trade.player,
      intel: economy.marketIntel,
      locations: world.locations,
      origin,
      currentDay: economy.situations.currentDay,
      saleFeeRate,
    });
  });
}

function careerSalvageMapEvents(signals: readonly SectorSalvageEvent[]) {
  return signals
    .filter(
      (event) =>
        event.type === 'pod-recovery' ||
        event.type === 'relics' ||
        event.type === 'emergency-salvage'
    )
    .map((event) => ({
      id: event.id,
      kind: 'salvage' as const,
      title: event.title,
      detail: event.description,
      locationId: event.id,
      dangerLevel: event.type === 'relics' ? (1 as const) : (3 as const),
    }));
}

export function createControllerStarModel(
  navigation: NavigationService,
  ship: ShipDefinition,
  economy: ControllerEconomy,
  selectedNpcId: string | null,
  sensorCrewSkill: number,
  sensorModifier: number,
  world: WorldMap,
  foreignSystem = false,
  saleFeeRate = 0.25,
  careerLevel = 1
) {
  const navigationSnapshot = navigation.getSnapshot();
  const inspectionTarget = ship.role === 'patrol' ? economy.patrol.inspectionTarget() : null;
  const bountyTarget = ship.role === 'patrol' ? economy.patrol.bountyTarget() : null;
  const npcShips = foreignSystem
    ? []
    : economy.sectorNpcs.npcs.flatMap((npc) => {
        if (npc.hullHp <= 0) return [];
        const definition = getShipDefinition(npc.shipId);
        if (!definition) return [];
        const position = economy.sectorNpcs.livePosition(npc);
        const contact = sectorSensorContactInfo({
          playerPosition: navigationSnapshot.currentPosition,
          targetPosition: position,
          sensorSkill: sensorCrewSkill,
          sensorModifier,
          civilianTransponder: npc.pirate !== true,
          pirate: npc.pirate === true,
        });
        const assigned = npc.id === inspectionTarget || npc.id === bountyTarget;
        if (!contact.visible && !assigned) return [];
        const member = contact.identified || assigned ? careerCastMember(npc.id) : undefined;
        return [
          {
            id: npc.id,
            isBountyTarget: npc.id === bountyTarget,
            isInspectionTarget: npc.id === inspectionTarget,
            locationId: npc.locationId,
            name: contact.identified || assigned ? npc.name : 'Unbekannter Kontakt',
            ...(member
              ? {
                  careerCharacter: {
                    portraitUrl: playerPortraitUrl(member.portraitId),
                    shipName: member.shipName,
                    hullName: definition.name,
                  },
                }
              : {}),
            job: contact.identified || assigned ? npc.job : 'patrol',
            ...(contact.identified && npc.factionId ? { factionId: npc.factionId } : {}),
            ...(contact.identified ? { insignia: npcInsignia(npc) } : {}),
            ...(contact.identified && npc.pirateMark ? { pirateMark: npc.pirateMark } : {}),
            position,
            headingRadians: economy.sectorNpcs.liveHeading(npc),
            isTravelling: economy.sectorNpcs.isTravelling(npc),
            activity: npc.activity,
            combatMode: economy.sectorNpcs.combatMode(npc),
            nominalLengthMeters: definition.nominalLengthMeters,
            spriteUrl: definition.sprite.assetUrl,
            spriteAspectRatio: definition.sprite.widthPx / definition.sprite.heightPx,
            hardpoints: definition.sprite.hardpoints,
          },
        ];
      });

  const access = { shipRole: ship.role, careerLevel };
  const signals = (foreignSystem ? [] : economy.salvageEvents.playerVisible).filter((event) =>
    salvageOfferVisible(access, event)
  );
  const eventLocations = signals.map(salvageEventLocation);
  const cargoScanner = foreignSystem
    ? null
    : cachedCargoMarketReport(
        economy,
        world,
        ship.id,
        navigationSnapshot.currentPosition,
        sensorCrewSkill,
        sensorModifier,
        saleFeeRate
      );
  const eventKey = [world.id, economy.situations.currentDay, ship.role, careerLevel].join('|');
  const buildEvents = () => controllerWorldEvents(economy, world, npcShips, access);
  const worldEvents = foreignSystem ? [] : readWorldEventReport(economy, eventKey, buildEvents);
  return {
    ...createStarMapViewModel(
      world,
      navigationSnapshot,
      ship,
      npcShips,
      selectedNpcId,
      eventLocations
    ),
    ...(cargoScanner ? { cargoScanner } : {}),
    worldEvents: [...careerSalvageMapEvents(signals), ...worldEvents],
  };
}
