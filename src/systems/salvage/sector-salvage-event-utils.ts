import type { DistressActionResult, SectorSalvageEvent } from '../../core/salvage-types';
import type { WorldLocation, WorldMap, WorldPoint } from '../../core/world-types';

export { createXorshiftRandom as randomFrom } from '../../core/seeded-random';

export function clampPoint(world: WorldMap, point: WorldPoint): WorldPoint {
  return {
    x: Math.max(180, Math.min(world.width - 180, point.x)),
    y: Math.max(180, Math.min(world.height - 180, point.y)),
  };
}

export function eventPosition(
  world: WorldMap,
  origin: WorldPoint,
  random: () => number
): WorldPoint {
  const angle = random() * Math.PI * 2;
  const distance = 520 + random() * 980;
  return clampPoint(world, {
    x: origin.x + Math.cos(angle) * distance,
    y: origin.y + Math.sin(angle) * distance,
  });
}

export function cloneEvent(event: SectorSalvageEvent): SectorSalvageEvent {
  return { ...event, position: { ...event.position } };
}

export function nearestTowFacility(
  world: WorldMap,
  event: SectorSalvageEvent
): WorldLocation | null {
  return (
    world.locations
      .filter(
        (location) =>
          location.activities.shipyard || location.activities.dock || location.activities.refuel
      )
      .map((location) => ({
        location,
        distance: Math.hypot(
          location.position.x - event.position.x,
          location.position.y - event.position.y
        ),
      }))
      .sort((first, second) => first.distance - second.distance)[0]?.location ?? null
  );
}

export function emptyResult(text: string, success = false): DistressActionResult {
  return {
    success,
    text,
    boardingRequired: false,
    salvageRights: false,
    rewardCredits: 0,
    towDestinationId: null,
    workHours: 0,
  };
}

export function salvageEventLocation(event: SectorSalvageEvent): WorldLocation {
  return {
    id: event.id,
    name: event.title,
    kind: 'wreck',
    position: event.position,
    radius: event.type === 'distress-rescue' ? 12 : 9,
    description: event.description,
    activities: { salvage: true, missions: event.type === 'distress-rescue' },
    dangerLevel:
      event.type === 'pod-recovery' || event.type === 'emergency-salvage'
        ? 3
        : event.type === 'distress-rescue' && event.distressTrap
          ? 2
          : 1,
  };
}

export function randomWreckKind(random: () => number): SectorSalvageEvent['wreckKind'] {
  const kinds = ['freighter', 'salvager', 'miner', 'patrol'] as const;
  return kinds[Math.floor(random() * kinds.length)] ?? 'freighter';
}
export function salvageSignal(
  world: WorldMap,
  origin: WorldPoint,
  random: () => number,
  day: number,
  serial: number,
  eligible: boolean,
  type: 'pod-recovery' | 'relics' | 'special-wreck' | 'emergency-salvage'
): SectorSalvageEvent {
  const kind = randomWreckKind(random);
  const pod = type === 'pod-recovery';
  const relic = type === 'relics';
  const emergency = type === 'emergency-salvage';
  return {
    id: `salvage-${emergency ? 'special-emergency' : relic ? 'special-relic' : pod ? 'special-pod' : 'special'}-${day}-${serial}`,
    type,
    title: emergency
      ? 'NOTBERGUNG · INSTABILES WRACK'
      : relic
        ? 'RELIKTJAGD · STUMMES ARCHIV'
        : pod
          ? 'RETTUNGSKAPSEL IM GEFECHT'
          : 'SELTENES BERGUNGSSIGNAL',
    description: emergency
      ? 'Instabiles Schiff. Enterteam (maximal drei) entsenden, Komponenten sichern und vor dem Rumpfbruch evakuieren.'
      : relic
        ? 'Flugschreiber im Wrackfeld auslesen und ein modifiziertes Schiffsmodul bergen. Der Fund gehört dir.'
        : pod
          ? 'Fünf Angreifer gegen sechs Verteidiger. Eine Kapselwache und freie Verteidiger greifen den Berger an. Kapsel bergen, entkommen und Überlebende abliefern. Prämie 4.500 Cr.'
          : 'Auspexanalyse meldet ein ungewöhnlich gut erhaltenes Wrack. Modifizierte Schiffssysteme möglich.',
    position: eventPosition(world, origin, random),
    wreckKind: kind,
    fieldSeed: Math.floor(random() * 0x7fffffff),
    createdDay: day,
    playerDeadlineDay: eligible ? day + 3 : day,
    playerAccepted: false,
    expiresDay: day + 8,
    resolved: false,
    claimedByNpcId: null,
    specialComponent: type === 'special-wreck',
    distressDamage: null,
    distressStage: null,
    distressTrap: false,
    salvageRights: false,
    distressDamageName: null,
    distressSeverity: null,
    distressRequiredEngineering: null,
    distressRepairHours: 0,
    distressCanRepair: false,
    distressTechSkill: null,
    distressRewardMin: pod ? 4500 : 0,
    distressRewardMax: pod ? 4500 : 0,
    distressDangerLevel: 0,
    distressTowDestinationId: null,
    distressPendingRewardCredits: 0,
  };
}

export function preparePodTransfer(
  world: WorldMap,
  event: SectorSalvageEvent | null,
  npcId?: string
): boolean {
  if (
    !event ||
    event.type !== 'pod-recovery' ||
    (npcId === undefined ? !event.playerAccepted : event.claimedByNpcId !== npcId) ||
    event.distressStage === 'towing'
  )
    return false;
  const destination = nearestTowFacility(world, event);
  if (!destination) return false;
  event.distressTowDestinationId = destination.id;
  event.distressStage = 'towing';
  event.distressPendingRewardCredits = event.distressRewardMin;
  return true;
}

export function finishSalvageTransfer(
  world: WorldMap,
  events: readonly SectorSalvageEvent[],
  locationId: string | null,
  eventId?: string,
  npcId?: string
): DistressActionResult | null {
  if (!locationId) return null;
  const event = events.find(
    (candidate) =>
      (candidate.type === 'distress-rescue' || candidate.type === 'pod-recovery') &&
      (!eventId || candidate.id === eventId) &&
      (candidate.type !== 'pod-recovery' || (candidate.claimedByNpcId ?? undefined) === npcId) &&
      candidate.distressStage === 'towing' &&
      candidate.distressTowDestinationId === locationId
  );
  if (!event) return null;
  const destination = world.locations.find((location) => location.id === locationId);
  const reward = Math.max(0, event.distressPendingRewardCredits);
  event.distressPendingRewardCredits = 0;
  event.distressStage = 'resolved';
  event.resolved = true;
  return {
    ...emptyResult(
      event.type === 'pod-recovery'
        ? `Überlebende bei ${destination?.name ?? locationId} übergeben.`
        : `Abschleppung abgeschlossen: Havarist bei ${destination?.name ?? locationId} übergeben.`,
      true
    ),
    rewardCredits: reward,
  };
}

/** At most one background rescue signal every eight days, no new save state. */
export function canOfferNpcPodSignal(events: readonly SectorSalvageEvent[], day: number): boolean {
  return (
    day > 0 &&
    day % 8 === 0 &&
    !events.some(
      (event) => event.type === 'pod-recovery' && (!event.resolved || event.createdDay === day)
    )
  );
}

export function pruneSalvageEvents(events: readonly SectorSalvageEvent[], day: number): void {
  for (const event of events) {
    if (
      !event.resolved &&
      event.expiresDay <= day &&
      !event.salvageRights &&
      !event.claimedByNpcId &&
      !event.playerAccepted &&
      event.distressStage !== 'towing'
    ) {
      event.resolved = true;
    }
  }
}
