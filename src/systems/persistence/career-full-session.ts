import { freightManagedNpc } from '../operations/freight-contract-service';
import { validateFreightReferences } from '../operations/freight-contract-checkpoint';
import type {
  CampaignActionPort,
  CampaignDefinition,
  CampaignSnapshot,
} from '../../core/campaign-types';
import type { EconomyResourceDefinition, NpcEconomyState } from '../../core/economy-types';
import {
  createPlayerProfile,
  snapshotPlayerProfile,
  type PlayerProfile,
} from '../../core/player-profile';
import type { PortDefinition } from '../../core/port-types';
import type { WorldMap } from '../../core/world-types';
import type { SectorNpcState } from '../../core/npc-types';
import { createCrewRosterService, type CrewRosterService } from '../crew/crew-roster-service';
import type { CareerCrewCheckpoint } from '../crew/career-crew-checkpoint';
import type { CareerEconomySessionCheckpoint } from '../economy/career-economy-session';
import type { CareerPlayerCheckpoint } from '../economy/career-player-checkpoint';
import {
  captureCareerPlayerSociety,
  stageCareerPlayerSociety,
  type CareerPlayerSocietyCheckpoint,
  type StagedCareerPlayerSociety,
} from './career-player-society';
import {
  createStrategicCombatService,
  type StrategicCombatService,
} from '../combat/strategic-combat-service';
import type {
  StrategicCombatantSetup,
  StrategicCombatArenaOptions,
} from '../combat/strategic-combat-types';
import type { CareerStrategicCombatCheckpoint } from '../combat/career-strategic-combat-checkpoint';
import { captureCareerNpcs, type CareerNpcCheckpoint } from './career-npc-checkpoint';
import { captureCareerPlayer } from '../economy/career-player-checkpoint';
import { captureCareerEconomySession } from '../economy/career-economy-session';
import { captureCareerPlayerShipSession } from '../ships/career-player-ship-session';
import { captureCareerOperationsSession } from './career-operations-session';
import { captureCareerFieldLegalSession } from './career-field-legal-session';
import { captureCareerCustody } from './career-custody-checkpoint';
import { captureCareerCampaigns } from './career-campaign-session';
import type { CareerPlayerShipCheckpoint } from '../ships/career-player-ship-session';
import type {
  CareerOperationsCheckpoint,
  StagedCareerOperationsSession,
} from './career-operations-session';
import { stageCareerOperationsSession } from './career-operations-session';
import type {
  CareerAsteroidFieldCheckpoint,
  CareerMinerFactory,
} from '../operations/asteroid-field-world';
import type { CareerCampaignWorldCheckpoint } from '../campaigns/career-campaign-world-checkpoint';
import type { NavigationCheckpoint } from '../navigation/navigation-persistence';
import {
  stageCareerNavigationWorld,
  type StagedCareerNavigationWorld,
} from './career-navigation-world-session';
import {
  stageCareerCommerceShipSession,
  type StagedCareerCommerceShipSession,
} from './career-commerce-ship-session';
import {
  stageCareerFieldLegalSession,
  type StagedCareerFieldLegalSession,
} from './career-field-legal-session';
import { stageCareerCustody, type StagedCareerCustody } from './career-custody-checkpoint';
import type { CareerCustodyCheckpoint } from './career-custody-checkpoint';
import { stageCareerCampaigns, type StagedCareerCampaignSession } from './career-campaign-session';
import {
  validateCareerSnapshot,
  type CareerJson,
  type CareerSnapshot,
} from './career-save-contract';

export interface CareerCombatSetup {
  readonly attacker: StrategicCombatantSetup;
  readonly defender: StrategicCombatantSetup;
  readonly arena?: StrategicCombatArenaOptions;
}

export interface CareerPlayerDomainCheckpoint {
  readonly version: 1;
  readonly profile: PlayerProfile;
  readonly controllerSecondsIntoDay?: number;
  readonly player: CareerPlayerCheckpoint;
  readonly society: CareerPlayerSocietyCheckpoint;
}

export interface StagedFullCareerSession {
  readonly profile: PlayerProfile;
  readonly controllerSecondsIntoDay?: number;
  readonly society: StagedCareerPlayerSociety;
  readonly navigationWorld: StagedCareerNavigationWorld;
  readonly commerce: StagedCareerCommerceShipSession;
  readonly crew: CrewRosterService;
  readonly operations: StagedCareerOperationsSession;
  readonly fieldsLegal: StagedCareerFieldLegalSession;
  readonly custody: StagedCareerCustody;
  readonly campaigns: StagedCareerCampaignSession;
  readonly combat: StrategicCombatService | null;
  /** Call only after the single active-session pointer is swapped. */
  activate(): void;
}

export interface CareerFullSessionDependencies {
  readonly baseWorld: WorldMap;
  readonly replacementTemplates?: readonly SectorNpcState[];
  readonly ports: readonly PortDefinition[];
  readonly resources: readonly EconomyResourceDefinition[];
  readonly factionIds: readonly string[];
  readonly economySeed: number;
  readonly starterShipId: string;
  readonly profile: PlayerProfile;
  readonly initialCruiseSpeed: number;
  readonly campaignDefinitions: readonly CampaignDefinition[];
  readonly makeMinerFactory: (session: {
    readonly commerce: StagedCareerCommerceShipSession;
    readonly operations: StagedCareerOperationsSession;
  }) => CareerMinerFactory;
  readonly campaignActions: (
    prepared: Omit<StagedFullCareerSession, 'campaigns' | 'combat' | 'activate'>
  ) => CampaignActionPort;
  readonly combatSetups: (
    prepared: Omit<StagedFullCareerSession, 'campaigns' | 'combat' | 'activate'>
  ) => CareerCombatSetup;
}

/** Capture only authoritative live services, with all interdependent sections in one tick. */
export function captureCareerFullSession(
  session: StagedFullCareerSession,
  baseWorld: WorldMap
): CareerSnapshot {
  const commerce = session.commerce.commerce;
  const ships = session.commerce.ships;
  const fieldsLegal = captureCareerFieldLegalSession(
    session.fieldsLegal.fields,
    session.fieldsLegal.claims,
    session.fieldsLegal.legal,
    session.fieldsLegal.wreckClaims
  );
  const playerShips = captureCareerPlayerShipSession(
    commerce.trade.player,
    ships.activeShipId,
    ships.ownership,
    ships.loadouts,
    ships.inventory,
    ships.research,
    ships.operating
  );
  const crew = session.crew.exportState();
  const assignments = Object.fromEntries(
    Object.entries(crew.assignments).filter(([shipId]) => ships.ownership.owns(shipId))
  );
  return validateCareerSnapshot({
    version: 1,
    sections: {
      navigation: session.navigationWorld.navigation.exportState(),
      player: {
        version: 1,
        profile: snapshotPlayerProfile(session.profile),
        ...(session.controllerSecondsIntoDay === undefined
          ? {}
          : { controllerSecondsIntoDay: session.controllerSecondsIntoDay }),
        player: captureCareerPlayer(commerce.trade.player),
        society: captureCareerPlayerSociety(session.society),
      },
      ships: playerShips,
      crew: { ...crew, assignments },
      economy: captureCareerEconomySession(commerce.economy),
      npcs: captureCareerNpcs(baseWorld, commerce.npcs),
      operations: captureCareerOperationsSession(session.operations),
      fields: fieldsLegal.fields,
      claims: fieldsLegal.claims,
      legal: fieldsLegal.legal,
      custody: captureCareerCustody(session.custody.prisoners, session.custody.player),
      combat: session.combat?.exportCareerState() ?? null,
      campaigns: captureCareerCampaigns(session.campaigns.campaigns),
      world: session.navigationWorld.world.exportCareerState(),
    },
  });
}

function section<T>(value: CareerJson): T {
  return value as unknown as T;
}

function validateCrewShips(
  crew: CrewRosterService,
  commerce: StagedCareerCommerceShipSession
): void {
  const owned = new Set(commerce.ships.ownership.snapshot().ownedShipIds);
  const assignments = crew.exportState().assignments;
  for (const shipId of Object.keys(assignments)) {
    if (!owned.has(shipId)) throw new Error('Crew assigned to an unowned saved ship');
  }
}

function stageCareerCommerceOperations(
  sections: CareerSnapshot['sections'],
  savedPlayer: CareerPlayerDomainCheckpoint,
  deps: CareerFullSessionDependencies,
  navigationWorld: StagedCareerNavigationWorld,
  prisoners: ReadonlySet<string>
): {
  readonly commerce: StagedCareerCommerceShipSession;
  readonly operations: StagedCareerOperationsSession;
} {
  const pendingOperations: { current: StagedCareerOperationsSession | null } = {
    current: null,
  };
  const commerce = stageCareerCommerceShipSession(
    {
      version: 1,
      commerce: {
        version: 1,
        player: savedPlayer.player,
        sector: {
          version: 1,
          npcs: section<CareerNpcCheckpoint>(sections.npcs),
          economy: section<CareerEconomySessionCheckpoint>(sections.economy),
        },
      },
      ships: section<CareerPlayerShipCheckpoint>(sections.ships),
    },
    deps.baseWorld,
    deps.ports,
    deps.resources,
    deps.economySeed,
    deps.starterShipId,
    ({ markets, simulation, player, npcs }) => {
      pendingOperations.current = stageCareerOperationsSession(
        section<CareerOperationsCheckpoint>(sections.operations),
        deps.baseWorld,
        npcs as readonly SectorNpcState[],
        markets,
        simulation,
        player,
        () => navigationWorld.navigation.getSnapshot().currentPosition,
        deps.replacementTemplates
      );
      return {
        isManaged: (npc) =>
          prisoners.has(npc.id) ||
          freightManagedNpc(player, npc.id) ||
          npc.id.startsWith('security-drone:') ||
          (npc.role === 'miner' &&
            npc.workLocationId === npc.locationId &&
            npc.autonomy?.phase === 'working' &&
            deps.baseWorld.locations.some(
              (location) => location.id === npc.locationId && location.activities.mine
            )) ||
          (Boolean('pirate' in npc && npc.pirate) &&
            deps.baseWorld.locations.some(
              (location) => location.id === npc.locationId && location.activities.mine
            ) &&
            !('travel' in npc && npc.travel)) ||
          pendingOperations.current!.blockades.assigned(npc.id),
        canTrade: (npc, locationId, resourceId) =>
          !pendingOperations.current!.blockades.blocksTrader(npc.id, locationId, resourceId),
        positions: Object.fromEntries(
          deps.baseWorld.locations.map((location) => [location.id, location.position])
        ),
        travel: {
          requestTravel: (npc, destinationId, reason) =>
            pendingOperations.current!.sector.requestTravel(
              npc as SectorNpcState,
              destinationId,
              reason
            ),
          requestPatrol: (npc) =>
            pendingOperations.current!.sector.requestPatrol(npc as SectorNpcState),
          isTravelling: (npc) =>
            pendingOperations.current!.sector.isTravelling(npc as SectorNpcState),
          quoteTravel: (npc, destinationId, credits) =>
            pendingOperations.current!.blockades.blocksTrader(npc.id, destinationId)
              ? null
              : pendingOperations.current!.sector.quoteTravel(
                  npc as SectorNpcState,
                  destinationId,
                  credits
                ),
        },
        onSale: (_npc: NpcEconomyState, _resourceId: string, _quantity: number, gross: number) =>
          pendingOperations.current!.population.collectTradeCommission(
            Math.max(0, Math.round((gross * 0.06) / 0.94))
          ),
      };
    }
  );
  const operations = pendingOperations.current;
  if (!operations) throw new Error('Missing staged career operations');
  return { commerce, operations };
}

function stageFullCareerSociety(
  saved: CareerPlayerSocietyCheckpoint,
  commerce: StagedCareerCommerceShipSession,
  factionIds: readonly string[],
  world: WorldMap
): StagedCareerPlayerSociety {
  const society = stageCareerPlayerSociety(
    saved,
    commerce.commerce.trade.player,
    commerce.commerce.npcs,
    commerce.ships.ownership.snapshot().ownedShipIds,
    factionIds,
    (id, amount) => {
      const pool = commerce.commerce.economy.simulation.pools[id];
      if (pool) pool.recordedLosses += amount;
    },
    world
  );
  if (society.freight) {
    validateFreightReferences(
      society.freight,
      commerce.commerce.economy.markets,
      new Set(world.locations.map((location) => location.id))
    );
  }
  return society;
}

function validateCareerDayClock(player: CareerPlayerDomainCheckpoint): void {
  const seconds = player.controllerSecondsIntoDay;
  if (seconds !== undefined && (!Number.isFinite(seconds) || seconds < 0 || seconds >= 180)) {
    throw new Error('Invalid saved economic day clock');
  }
}

/**
 * Restore the 14 canonical save sections against one isolated dependency
 * graph. It cannot update or replace a live game until the caller commits it.
 */
export function stageCareerFullSession(
  candidate: CareerSnapshot,
  deps: CareerFullSessionDependencies
): StagedFullCareerSession {
  const { sections } = validateCareerSnapshot(candidate);
  const savedPlayer = section<CareerPlayerDomainCheckpoint>(sections.player);
  if (!savedPlayer || savedPlayer.version !== 1 || !savedPlayer.profile) {
    throw new Error('Invalid career player domain');
  }
  const profile = createPlayerProfile(savedPlayer.profile);
  validateCareerDayClock(savedPlayer);
  const navigationWorld = stageCareerNavigationWorld(
    deps.baseWorld,
    section<NavigationCheckpoint>(sections.navigation),
    section<CareerCampaignWorldCheckpoint>(sections.world),
    deps.initialCruiseSpeed
  );
  const prisoners = new Set<string>();
  const { commerce, operations } = stageCareerCommerceOperations(
    sections,
    savedPlayer,
    deps,
    navigationWorld,
    prisoners
  );
  const society = stageFullCareerSociety(
    savedPlayer.society,
    commerce,
    deps.factionIds,
    deps.baseWorld
  );
  const crew = createCrewRosterService(profile, section<CareerCrewCheckpoint>(sections.crew));
  validateCrewShips(crew, commerce);
  const fieldsLegal = stageCareerFieldLegalSession(
    {
      version: 1,
      fields: section<CareerAsteroidFieldCheckpoint>(sections.fields),
      claims: sections.claims as never,
      legal: sections.legal as never,
    },
    deps.baseWorld.locations,
    deps.makeMinerFactory({ commerce, operations }),
    commerce.commerce.npcs
  );
  const custody = stageCareerCustody(
    section<CareerCustodyCheckpoint>(sections.custody),
    fieldsLegal.legal,
    commerce.commerce.npcs,
    commerce.ships.activeShipId
  );
  for (const id of custody.prisoners) prisoners.add(id);
  const prepared = {
    profile,
    ...(savedPlayer.controllerSecondsIntoDay === undefined
      ? {}
      : { controllerSecondsIntoDay: savedPlayer.controllerSecondsIntoDay }),
    navigationWorld,
    commerce,
    society,
    crew,
    operations,
    fieldsLegal,
    custody,
  };
  const campaigns = stageCareerCampaigns(
    section<CampaignSnapshot>(sections.campaigns),
    deps.campaignDefinitions,
    deps.campaignActions(prepared)
  );
  try {
    const savedCombat = sections.combat;
    const combat =
      savedCombat === null
        ? null
        : (() => {
            const setups = deps.combatSetups(prepared);
            const saved = section<CareerStrategicCombatCheckpoint>(savedCombat);
            return createStrategicCombatService(
              setups.attacker,
              setups.defender,
              saved.seed,
              setups.arena,
              saved
            );
          })();
    return {
      ...prepared,
      campaigns,
      combat,
      activate: () => campaigns.activate(),
    };
  } catch (error) {
    campaigns.campaigns.destroy();
    throw error;
  }
}
