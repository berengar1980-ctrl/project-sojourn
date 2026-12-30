import {
  careerCastMember,
  CAREER_STARTER_SHIP_ID,
  type CareerCastMember,
} from '../../core/career-cast';
import type { SectorNpcState } from '../../core/npc-types';
import type { ShipDefinition } from '../../core/ship-types';
import type { WorldMap } from '../../core/world-types';
import { assignNpcCrew } from '../../data/crew/npc-crew';
import { isServicedPort } from '../../core/port-service-policy';
import { getShipDefinition, resolveShipRuntimeSetup, shipPurchasePrice } from '../ships';
import { beginNpcAutonomyPhase, markNpcTravelStarted } from './npc-autonomy';
import { ensureNpcInstalledComponents } from './npc-upgrade-service';

type RequestTravel = (npc: SectorNpcState, destinationId: string, reason: string) => boolean;

function hasPendingWork(npc: SectorNpcState): boolean {
  const autonomy = npc.autonomy;
  return Boolean(
    Object.values(npc.cargo).some((amount) => amount > 0) ||
    autonomy?.pendingDestinationId ||
    autonomy?.pendingTrade ||
    autonomy?.pendingSaleResourceId ||
    autonomy?.delivery ||
    autonomy?.depotVisit ||
    (autonomy && !['docking', 'resting', 'thinking', 'ready'].includes(autonomy.phase))
  );
}

function canChangeCareerHull(npc: SectorNpcState): boolean {
  return (
    npc.hullHp > 0 &&
    npc.retiredUntilDay === undefined &&
    !npc.travel &&
    !npc.combatMovement &&
    (npc.combatRecoverySeconds ?? 0) <= 0 &&
    (npc.successfulRuns >= 3 || (npc.lastOperatingChargeDay ?? 0) >= 3) &&
    !hasPendingWork(npc)
  );
}

/**
 * Named captains use the ordinary trade economy until they can buy their own ship.
 * A shipyard visit is real travel, not a teleport or a free hull replacement.
 * Returns true while a named captain is still in the starter, suppressing generic refits.
 */
export function progressCareerCast(
  world: WorldMap,
  npc: SectorNpcState,
  requestTravel: RequestTravel
): boolean {
  const member = careerCastMember(npc.id);
  if (!member || npc.shipId !== CAREER_STARTER_SHIP_ID) return false;
  const port = world.locations.find((location) => location.id === npc.locationId);
  if (!port || !isServicedPort(port) || !canChangeCareerHull(npc)) return true;

  const ship = getShipDefinition(member.preferredShipId);
  if (!ship) return true;
  const price = shipPurchasePrice(ship);
  const reserve = member.job === 'freighter' ? 650000 : 350000;
  if (npc.credits < price + reserve) return true;

  if (!port.activities.shipyard) {
    const distance = (location: typeof port) =>
      Math.hypot(location.position.x - port.position.x, location.position.y - port.position.y);
    const yards = world.locations
      .filter((location) => location.activities.shipyard && isServicedPort(location))
      .sort((a, b) => distance(a) - distance(b));
    for (const yard of yards) {
      if (requestTravel(npc, yard.id, 'Werftflug · ' + ship.name)) {
        markNpcTravelStarted(npc);
        npc.activity = 'Werftflug · ' + ship.name;
        break;
      }
    }
    return true;
  }

  npc.credits -= price;
  equipCareerCastShip(npc, member, ship);
  return true;
}

/** Apply the canonical hull to the existing captain (also used by replacement insurance). */
export function equipCareerCastShip(
  npc: SectorNpcState,
  member: CareerCastMember,
  ship: ShipDefinition
): void {
  npc.shipId = ship.id;
  npc.job = member.job;
  npc.role = member.job;
  npc.workResourceIds = member.workResourceIds ?? [];
  if (member.workLocationId) npc.workLocationId = member.workLocationId;
  if (member.job === 'freighter') npc.tradeCharter = 'independent';
  delete npc.installedComponents;
  const installed = ensureNpcInstalledComponents(npc);
  const runtime = resolveShipRuntimeSetup(ship, { installed });
  npc.cargoCapacity = runtime.cargoCapacityTons;
  npc.normalCargoCapacity =
    member.job === 'miner' || member.job === 'salvager'
      ? Math.max(20, Math.round(runtime.cargoCapacityTons * 0.35))
      : runtime.cargoCapacityTons;
  npc.hullMaxHp = npc.hullHp = runtime.hullMaxHp;
  npc.fuelCapacity = npc.fuel = runtime.stats.fuelCapacity;
  npc.fuelUse = runtime.stats.fuelUse;
  assignNpcCrew(npc, ship);
  npc.lastHullUpgradeRun = npc.lastComponentUpgradeRun = npc.successfulRuns;
  delete npc.autonomy;
  beginNpcAutonomyPhase(npc, member.job === 'patrol' ? 'patrol-rest' : 'resting');
  npc.activityId = 'shipyard-upgrade';
  npc.activity = 'Schiffsübernahme · ' + ship.name;
}
