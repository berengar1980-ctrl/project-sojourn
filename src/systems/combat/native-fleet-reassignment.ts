import {
  defaultFleetHostility,
  isFleetHostile,
  type FleetHostility,
} from './native-fleet-hostility';
import type { MutableCombatant, StrategicCombatSide } from './strategic-combat-types';
import type { FleetEncounterPolicy } from './native-fleet-ship-types';
import type { StrategicCombatService } from './strategic-combat-service-types';

export type NativeFleetDriver = StrategicCombatSide | 'both';

interface FleetAssignment {
  readonly beforePrimaryAttackerReplacement?: () => void;
  readonly services: readonly StrategicCombatService[];
  readonly drivers: NativeFleetDriver[];
  readonly ships: readonly MutableCombatant[];
  readonly teams: ReadonlyMap<string, string>;
  readonly hostility?: FleetHostility;
  readonly escaped: ReadonlySet<string>;
  readonly priorityTarget?: (source: MutableCombatant) => MutableCombatant | undefined;
}

interface Engagement {
  readonly serviceIndex: number;
  readonly owner: MutableCombatant;
  readonly target: MutableCombatant;
  readonly side: StrategicCombatSide;
}

function actor(service: StrategicCombatService, side: StrategicCombatSide): MutableCombatant {
  const ship = service.getParallelActor?.(side);
  if (!ship) throw new Error('Fleet actor reference is missing');
  return ship;
}

function live(ship: MutableCombatant, context: FleetAssignment): boolean {
  return ship.hullHp > 0 && !context.escaped.has(ship.setup.id);
}

function enemy(a: MutableCombatant, b: MutableCombatant, context: FleetAssignment): boolean {
  return isFleetHostile(a, b, context.teams, context.hostility ?? defaultFleetHostility);
}

/** Every physical ship has precisely one owning AI/physics driver. */
function activeEngagements(context: FleetAssignment): Engagement[] {
  const engagements: Engagement[] = [];
  for (const [index, service] of context.services.entries()) {
    if (service.getStatus().winner !== null) continue;
    const sides: readonly StrategicCombatSide[] =
      context.drivers[index] === 'both'
        ? ['attacker', 'defender']
        : [context.drivers[index] as StrategicCombatSide];
    for (const side of sides) {
      const owner = actor(service, side);
      const target = actor(service, side === 'attacker' ? 'defender' : 'attacker');
      if (!live(owner, context) || !live(target, context)) continue;
      engagements.push({ serviceIndex: index, owner, target, side });
    }
  }
  return engagements;
}

function freeCombatant(
  service: StrategicCombatService,
  driven: NativeFleetDriver,
  context: FleetAssignment
): { ship: MutableCombatant; side: StrategicCombatSide } | null {
  const state = service.getStatus();
  if (driven === 'both') {
    if (state.winner !== null) {
      if (state.outcomeReason !== 'destruction' && state.outcomeReason !== 'escape') return null;
      if (state.winner === 'draw') return null;
      const ship = actor(service, state.winner);
      return live(ship, context) ? { ship, side: state.winner } : null;
    }
    // A shared participant can escape in another service. The fleet frame
    // correctly skips that service, so it cannot set its own winner first.
    // Release the surviving actor here rather than leaving its AI frozen.
    const attacker = actor(service, 'attacker');
    const defender = actor(service, 'defender');
    if (live(attacker, context) && !live(defender, context))
      return { ship: attacker, side: 'attacker' };
    if (live(defender, context) && !live(attacker, context))
      return { ship: defender, side: 'defender' };
    return null;
  }
  const side = driven;
  const ship = actor(service, side);
  const target = actor(service, side === 'attacker' ? 'defender' : 'attacker');
  if (!live(ship, context)) return null;
  // A settled duel or an opponent who has escaped in ANOTHER duel frees this ship.
  if (state.winner === null && live(target, context)) return null;
  if (state.outcomeReason === 'boarding' || state.outcomeReason === 'surrender') return null;
  return { ship, side };
}

function separation(a: MutableCombatant, b: MutableCombatant): number {
  return Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y);
}

interface TargetChoice {
  readonly opponent: MutableCombatant;
  /** One extra attacker can be peeled off a friendly 1v2 by changing ONLY its own target. */
  readonly intercept?: Engagement;
}

/** Prefer the nearest real encounter, but split a nearby overloaded 1v2. */
function chooseTarget(
  free: MutableCombatant,
  context: FleetAssignment,
  engagements: readonly Engagement[]
): TargetChoice | null {
  const priority = context.priorityTarget?.(free);
  if (priority && live(priority, context) && enemy(free, priority, context))
    return { opponent: priority };
  const opponents = context.ships
    .filter((ship) => live(ship, context) && enemy(free, ship, context))
    .sort((a, b) => separation(free, a) - separation(free, b));
  const nearest = opponents[0];
  if (!nearest) return null;

  const peel: { choice: TargetChoice; distance: number }[] = [];
  for (const friendly of engagements) {
    if (!live(friendly.owner, context) || friendly.owner === free) continue;
    if (context.teams.get(free.setup.id) !== context.teams.get(friendly.owner.setup.id)) continue;
    const secondaries = engagements.filter(
      (other) =>
        other.target === friendly.owner &&
        other.owner !== friendly.target &&
        other.owner !== free &&
        live(other.owner, context) &&
        enemy(free, other.owner, context) &&
        enemy(other.owner, free, context) &&
        context.drivers[other.serviceIndex] !== 'both'
    );
    for (const secondary of secondaries) {
      peel.push({
        choice: { opponent: secondary.owner, intercept: secondary },
        distance: separation(free, secondary.owner),
      });
    }
  }
  peel.sort((a, b) => a.distance - b.distance);
  const closestPeel = peel[0];
  // A nearby secondary attacker has priority. Do not cross the whole map to
  // peel one off when another fight is much closer.
  if (closestPeel && closestPeel.distance <= separation(free, nearest) * 1.3 + 120) {
    return closestPeel.choice;
  }
  // A surviving main duelist should first face an EXTRA ship already
  // attacking it. That attacker retains its own AI/cooldown ownership;
  // reciprocal targets make a real new 1v1, with any others still supporting.
  const incoming = engagements
    .filter(
      (link) =>
        link.target === free &&
        enemy(free, link.owner, context) &&
        context.drivers[link.serviceIndex] !== 'both'
    )
    .sort((a, b) => separation(free, a.owner) - separation(free, b.owner))[0];
  return { opponent: incoming?.owner ?? nearest };
}

/**
 * A completed 1v1 becomes a 2v1 only when its REAL survivor joins a battle.
 * If the friendly ship is outnumbered, peel its secondary attacker into a
 * fresh 1v1 instead. All existing native ship/service instances are retained.
 */
export function reassignNativeFleetTargets(context: FleetAssignment): void {
  for (const [index, service] of context.services.entries()) {
    const available = freeCombatant(service, context.drivers[index]!, context);
    if (!available) continue;
    const choice = chooseTarget(available.ship, context, activeEngagements(context));
    if (!choice) continue;
    if (index === 0 && available.side === 'defender') context.beforePrimaryAttackerReplacement?.();
    const assigned =
      context.drivers[index] === 'both'
        ? service.retargetParallelSurvivor?.(
            available.side,
            choice.opponent,
            service.getStatus().winner === null
          )
        : service.redirectParallelSupport?.(choice.opponent);
    if (!assigned) continue;
    context.drivers[index] = available.side;

    // The secondary attacker is already being simulated by its OWN service.
    // Redirect that service's target toward the arriving defender; do not
    // create a new service or advance any actor a second time.
    if (choice.intercept) {
      context.services[choice.intercept.serviceIndex]?.redirectParallelSupport?.(available.ship);
    }
  }
}

/** A supporter may target a primary duelist, never another ordinary supporter.
 * Reciprocal single-owner links count as a real duel without merging drivers.
 */
function mainDuelists(engagements: readonly Engagement[]): Set<MutableCombatant> {
  const main = new Set<MutableCombatant>();
  for (const link of engagements) {
    if (engagements.some((other) => other.owner === link.target && other.target === link.owner)) {
      main.add(link.owner);
      main.add(link.target);
    }
  }
  return main;
}

/** Repair actual AI targets, not merely the map overlay. Keep red player links intact. */
export function repairNativeFleetSupportChains(
  context: FleetAssignment,
  isLinked: (sourceId: string, targetId: string) => boolean
): void {
  for (const initial of activeEngagements(context)) {
    const links = activeEngagements(context);
    const main = mainDuelists(links);
    const link = links.find((entry) => entry.owner === initial.owner);
    if (!link || main.has(link.owner) || main.has(link.target)) continue;
    if (isLinked(link.owner.setup.id, link.target.setup.id)) continue;
    const targetLink = links.find((entry) => entry.owner === link.target);
    if (!targetLink) continue;
    const service = context.services[link.serviceIndex]!;
    if (context.drivers[link.serviceIndex] === 'both' || service.getStatus().boardingInitiator)
      continue;

    const primary = [...main]
      .filter((target) => enemy(link.owner, target, context))
      .sort((a, b) => separation(link.owner, a) - separation(link.owner, b))[0];
    if (primary && service.redirectParallelSupport?.(primary)) continue;

    // No hostile main duel is available. Pair the two independent owners,
    // rather than adding another link to the end of a support chain.
    const targetService = context.services[targetLink.serviceIndex]!;
    if (
      context.drivers[targetLink.serviceIndex] !== 'both' &&
      !targetService.getStatus().boardingInitiator &&
      !isLinked(targetLink.owner.setup.id, targetLink.target.setup.id) &&
      enemy(link.owner, link.target, context) &&
      enemy(link.target, link.owner, context)
    ) {
      targetService.redirectParallelSupport?.(link.owner);
    }
  }
}

export function configureExternalTarget(
  pairs: readonly StrategicCombatService[],
  drivers: NativeFleetDriver[],
  policy?: FleetEncounterPolicy
): void {
  if (!policy) return;
  const index = pairs.findIndex(
    (service) => service.getStatus().attackerId === policy.externalTargetId
  );
  if (index < 0 || !pairs[index]?.setParallelDriver?.('defender')) {
    throw new Error('External mission target requires a defender-owned pair');
  }
  drivers[index] = 'defender';
}

export function encounterPriorityTarget(
  policy: FleetEncounterPolicy | undefined,
  actors: ReadonlyMap<string, MutableCombatant>
): ((source: MutableCombatant) => MutableCombatant | undefined) | undefined {
  if (!policy) return undefined;
  return (source) => {
    const id = policy.priorityTargetId(source.setup.id);
    return id ? actors.get(id) : undefined;
  };
}
