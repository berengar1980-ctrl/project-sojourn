import { resolveNpcPodRecovery } from './pod-recovery-lod';
import { scenarioForWorld, type CampaignScenario } from '../data/campaigns/campaign-scenarios';
import { createMiningEconomyService } from '../systems/economy/mining-economy-service';
import { createSalvageEconomyService } from '../systems/economy/salvage-economy-service';
import { createNpcSmugglingService } from '../systems/economy/npc-smuggling-service';
import { createNpcSalvageEventService } from '../systems/npcs/npc-salvage-event-service';
import type { SectorNpcState } from '../core/npc-types';
import type { StagedFullCareerSession } from '../systems/persistence/career-full-session';
import type { ControllerEconomy } from './game-controller-economy';

/**
 * Bind the live controller to one detached Career session. Never recreate
 * markets, the player wallet, NPCs, or day-zero economy transactions here.
 */
export function controllerEconomyFromCareer(
  session: StagedFullCareerSession,
  notice: (message: string) => void,
  scenario: CampaignScenario = scenarioForWorld(session.navigationWorld.world.baseWorld().id)
): ControllerEconomy {
  const { commerce } = session.commerce;
  const { economy, trade } = commerce;
  const { operations, fieldsLegal, society } = session;
  const { population, sector, blockades, patrol, salvageEvents } = operations;
  const research = session.commerce.ships.research;
  const npcSmuggling = createNpcSmugglingService(
    sector.npcs,
    sector,
    notice,
    Math.random,
    economy.situations.currentDay,
    (id, amount) => {
      const pool = economy.simulation.pools[id];
      if (pool) pool.recordedLosses += amount;
    },
    society.smuggling,
    (id) => scenario.ports.find((port) => port.locationId === id) ?? null
  );
  economy.markets.setIllegalPricePressure(society.smuggling.illegalPricePressure);
  economy.npcs.setSaleObserver((npc, resourceId, amount, gross) => {
    npcSmuggling.recordSale(npc as SectorNpcState, resourceId, amount, gross);
  });
  const npcSalvageEvents = createNpcSalvageEventService({
    resolvePodRecovery: resolveNpcPodRecovery,
    world: scenario.world,
    sector,
    events: salvageEvents,
    research,
  });
  return {
    scenario,
    protectsPirate: (id) =>
      Boolean(
        id &&
        (society.smuggling.state.protectionFaction === id || society.charter.protectsPirate(id))
      ),
    blockades,
    asteroidClaims: fieldsLegal.claims,
    wreckClaims: fieldsLegal.wreckClaims,
    legal: fieldsLegal.legal,
    securityDrones: new Map(),
    localPirates: new Map(),
    npcPrisoners: new Set(session.custody.prisoners),
    patrol,
    markets: economy.markets,
    situations: economy.situations,
    marketIntel: economy.intel,
    trade,
    smuggling: society.smuggling,
    charters: society.charter,
    population,
    npcSmuggling,
    simulation: economy.simulation,
    mining: createMiningEconomyService(economy.simulation, trade),
    salvage: createSalvageEconomyService(economy.simulation, trade),
    components: session.commerce.ships.inventory,
    shipyardResearch: research,
    salvageEvents,
    npcSalvageEvents,
    npcs: economy.npcs,
    sectorNpcs: sector,
  };
}
