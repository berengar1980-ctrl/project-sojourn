import { raidCombatStrength, raidOpportunity } from './npc-raid-risk';
import { fuelForDistance, FUEL_PRICE_PER_UNIT, MIN_ROUTE_FUEL } from '../../core/fuel-pricing';
import { pirateHomePort } from '../../core/pirate-ports';
import { stableHash as hashId } from '../../core/stable-hash';
import { isSecurityDrone } from '../../core/security-drone';
import type { SectorNpcState } from '../../core/npc-types';
import type { RouteThreatContact } from '../navigation/route-planner';
import { pirateHuntAllowedAt, pirateThreatStrength } from './npc-pirate-classes';

import type { WorldMap, WorldPoint } from '../../core/world-types';

import { type RoutePlan, type RouteProfile } from '../navigation/route-planner';

export { FUEL_DISTANCE_SCALE } from '../../core/fuel-pricing';

export { stableHash as hashId } from '../../core/stable-hash';

export function routeProfile(npc: SectorNpcState): RouteProfile {
  if (npc.pirate) return 'fast';
  if (npc.job === 'patrol') return npc.aggression >= 35 ? 'fast' : 'balanced';
  if (npc.aggression <= 28) return 'safe';
  if (npc.aggression >= 68) return 'fast';
  return npc.job === 'miner' || npc.job === 'salvager' ? 'safe' : 'balanced';
}

export function routeFuel(npc: SectorNpcState, route: RoutePlan): number {
  return Math.max(MIN_ROUTE_FUEL, fuelForDistance(route.distance, npc.fuelUse));
}

/** Assign a physical leg only after its fuel and budget checks have succeeded. */
export function assignNpcTravel(
  npc: SectorNpcState,
  route: RoutePlan,
  targetLocationId: string,
  finalTargetId: string,
  refuelStops: readonly string[],
  reason: string
): boolean {
  npc.travel = {
    finalTargetId,
    targetLocationId,
    routePoints: route.points,
    routeDistance: route.distance,
    distanceTravelled: 0,
    fuelRequired: routeFuel(npc, route),
    profile: route.profile,
    refuelStops,
  };
  npc.activityId = 'travel';
  npc.activity = reason;
  return true;
}

/** NPC captains weigh nearby real piracy against patrol cover using their own risk preference. */
export function npcRouteThreats(
  self: SectorNpcState,
  npcs: readonly SectorNpcState[],
  livePosition: (npc: SectorNpcState) => WorldPoint
): RouteThreatContact[] {
  if (self.pirate || self.job === 'patrol') return [];
  return npcs
    .filter(
      (npc) => npc.id !== self.id && activeContact(npc) && (npc.pirate || npc.job === 'patrol')
    )
    .map((npc) => ({
      position: livePosition(npc),
      kind: npc.pirate ? ('pirate' as const) : ('patrol' as const),
      strength: pirateThreatStrength(npc),
    }));
}

export function routePoint(route: readonly WorldPoint[], distance: number): WorldPoint {
  let remaining = Math.max(0, distance);
  for (let index = 1; index < route.length; index += 1) {
    const from = route[index - 1]!;
    const to = route[index]!;
    const segment = Math.hypot(to.x - from.x, to.y - from.y);
    if (remaining <= segment || index === route.length - 1) {
      const t = segment <= 0 ? 1 : Math.min(1, remaining / segment);
      return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    }
    remaining -= segment;
  }
  return route[route.length - 1] ?? { x: 0, y: 0 };
}

export function routeHeading(route: readonly WorldPoint[], distance: number): number {
  const here = routePoint(route, distance);
  const ahead = routePoint(route, distance + 20);
  const dx = ahead.x - here.x;
  const dy = ahead.y - here.y;
  return Math.hypot(dx, dy) > 0.001 ? Math.atan2(dy, dx) : 0;
}

export function locationPoint(world: WorldMap, id: string): WorldPoint {
  return world.locations.find((location) => location.id === id)?.position ?? { x: 0, y: 0 };
}

export function patrolDestination(world: WorldMap, npc: SectorNpcState): string | null {
  const origin = locationPoint(world, npc.locationId);
  const candidates = world.locations
    .filter(
      (location) =>
        location.id !== npc.locationId &&
        (location.activities.trade || location.activities.dock || location.activities.mine)
    )
    .map((location) => {
      const distance = Math.hypot(location.position.x - origin.x, location.position.y - origin.y);
      const dangerBias = location.dangerLevel * (1.2 + npc.aggression / 100);
      const random = (hashId(npc.id + ':' + npc.successfulRuns + ':' + location.id) % 1000) / 1000;
      return { id: location.id, score: dangerBias + random * 1.4 - distance / 4200 };
    })
    .sort((first, second) => second.score - first.score);
  return candidates[0]?.id ?? null;
}

interface PirateHuntQuote {
  readonly fuelExpense: number;
}

function activeContact(npc: SectorNpcState): boolean {
  return (
    npc.hullHp > 0 && npc.retiredUntilDay === undefined && (npc.combatRecoverySeconds ?? 0) <= 0
  );
}

/** Distance to the still-unflown part of the current, authoritative travel leg. */
export function remainingTradeRouteDistance(
  location: WorldPoint,
  travel: NonNullable<SectorNpcState['travel']>
): number {
  if (!travel.routePoints?.length || !Number.isFinite(travel.distanceTravelled)) return Infinity;
  let remaining = Math.max(0, travel.distanceTravelled);
  let nearest = Infinity;
  for (let index = 1; index < travel.routePoints.length; index += 1) {
    const from = travel.routePoints[index - 1]!;
    const to = travel.routePoints[index]!;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    if (length <= 0) continue;
    if (remaining >= length) {
      remaining -= length;
      continue;
    }
    const projection =
      ((location.x - from.x) * dx + (location.y - from.y) * dy) / (length * length);
    const t = Math.max(remaining / length, Math.min(1, projection));
    nearest = Math.min(
      nearest,
      Math.hypot(location.x - from.x - t * dx, location.y - from.y - t * dy)
    );
    remaining = 0;
  }
  return nearest;
}

function trafficProximity(location: WorldPoint, entry: SectorNpcState, point: WorldPoint): number {
  const distance = Math.hypot(point.x - location.x, point.y - location.y);
  if (distance < 520) return 1;
  if (distance < 1000) return 0.4;
  return entry.travel && remainingTradeRouteDistance(location, entry.travel) < 520 ? 0.35 : 0;
}

function pirateTrafficAt(
  location: WorldPoint,
  npcs: readonly SectorNpcState[],
  livePosition: (entry: SectorNpcState) => WorldPoint,
  pirate: SectorNpcState,
  locationId: string
): { traffic: number; cargoUnits: number; rivals: number; patrols: number } {
  let traffic = 0;
  let cargoUnits = 0;
  let rivals = 0;
  let patrols = 0;
  const security = npcs.filter(
    (entry) =>
      activeContact(entry) &&
      !entry.combatMovement &&
      !entry.travel &&
      isSecurityDrone(entry.id) &&
      entry.locationId === locationId
  );
  const fieldPirate = { ...pirate, locationId };
  for (const entry of npcs) {
    if (!activeContact(entry) || entry.combatMovement) continue;
    if (isSecurityDrone(entry.id)) {
      if (security.includes(entry)) patrols += raidCombatStrength(entry);
      continue;
    }
    const proximity = trafficProximity(location, entry, livePosition(entry));
    if (!proximity) continue;
    if (entry.pirate) {
      if (entry.id !== pirate.id) rivals += proximity;
    } else if (entry.job === 'patrol') {
      patrols += proximity * raidCombatStrength(entry);
    } else if (entry.job === 'freighter' || entry.job === 'miner' || entry.job === 'salvager') {
      const carried = Object.values(entry.cargo).reduce(
        (sum, units) => sum + Math.max(0, Number(units) || 0),
        0
      );
      if (carried <= 0 || (!entry.travel && entry.autonomy?.phase !== 'working')) continue;
      if (raidOpportunity(fieldPirate, entry, security) <= 0) continue;
      traffic += proximity;
      cargoUnits += proximity * carried;
    }
  }
  return { traffic, cargoUnits, rivals, patrols };
}

/**
 * Pirate hunting is funded by anticipated traffic, not an unconditional patrol wage.
 * Cargo is a rough opportunity signal; no loot is minted when choosing a hunting ground.
 */
export function pirateHuntDestination(
  world: WorldMap,
  npc: SectorNpcState,
  npcs: readonly SectorNpcState[],
  livePosition: (entry: SectorNpcState) => WorldPoint,
  quoteTravel?: (destinationId: string) => PirateHuntQuote | null
): string | null {
  const homeId = pirateHomePort(npc.factionId);
  const home = world.locations.find((location) => location.id === homeId);
  const available = Math.max(0, npc.credits);
  const hullFraction = npc.hullMaxHp > 0 ? npc.hullHp / npc.hullMaxHp : 0;
  if (hullFraction < 0.4) return home && home.id !== npc.locationId ? home.id : null;

  const candidates = world.locations
    .filter(
      (location) =>
        (location.id !== npc.locationId ||
          (npc.pirateHuntZoneId === location.id && (npc.pirateHuntCycles ?? 0) > 0)) &&
        location.id !== homeId &&
        pirateHuntAllowedAt(npc, location) &&
        (location.activities.trade || location.activities.mine || location.activities.salvage)
    )
    .map((location) => {
      const quote = quoteTravel?.(location.id);
      if (quoteTravel && !quote) return null;
      const fuelExpense = quote?.fuelExpense ?? 0;
      const { traffic, cargoUnits, rivals, patrols } = pirateTrafficAt(
        location.position,
        npcs,
        livePosition,
        npc,
        location.id
      );
      const estimatedOpportunity = traffic * 1400 + Math.min(cargoUnits, 100) * 80;
      // All permanent field drones are sector NPCs from day zero. Only live
      // contacts count, not nominal protection or destroyed replacements.
      const relativeSecurity = patrols / Math.max(1, raidCombatStrength(npc));
      const riskCost =
        relativeSecurity * (1800 - npc.aggression * 9) + rivals * 450 + (1 - hullFraction) * 1400;
      const homeDistance = home
        ? Math.hypot(home.position.x - location.position.x, home.position.y - location.position.y)
        : 2000;
      const returnFuelReserve = fuelForDistance(homeDistance, npc.fuelUse) * FUEL_PRICE_PER_UNIT;
      const net = estimatedOpportunity - riskCost - fuelExpense - returnFuelReserve;
      const minimum = available < 1500 ? 350 : 0;
      if (net <= minimum) return null;
      const jitter = (hashId(npc.id + ':' + npc.successfulRuns + ':' + location.id) % 1000) / 1000;
      return {
        id: location.id,
        score: net + jitter * 125 + location.dangerLevel * 20,
      };
    })
    .filter((entry): entry is { id: string; score: number } => entry !== null)
    .sort((first, second) => second.score - first.score);

  const best = candidates[0];
  if (!best) return home && home.id !== npc.locationId ? home.id : null;

  // A remaining hunt cycle is not a reason to keep an unprofitable hunting ground.
  if (
    npc.pirateHuntZoneId === best.id &&
    (npc.pirateHuntCycles ?? 0) > 0 &&
    npc.locationId === best.id
  ) {
    npc.pirateHuntCycles = Math.max(0, (npc.pirateHuntCycles ?? 0) - 1);
    return null;
  }
  npc.pirateHuntZoneId = best.id;
  npc.pirateHuntCycles = 2 + (hashId(npc.id + ':' + best.id) % 5);
  return best.id;
}

export function nearestLocation(world: WorldMap, position: WorldPoint): string | null {
  return (
    world.locations
      .map((location) => ({
        id: location.id,
        distance: Math.hypot(location.position.x - position.x, location.position.y - position.y),
      }))
      .sort((a, b) => a.distance - b.distance)[0]?.id ?? null
  );
}
