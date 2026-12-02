import type { MutableCombatant, SharedFieldCombatWorld } from './strategic-combat-types';

type ActorSource = readonly MutableCombatant[];
type IsEscaped = (id: string) => boolean;

interface FieldContactStep {
  readonly sources: Map<ActorSource, IsEscaped>;
  readonly claimed: Set<string>;
  readonly asteroidImpacts: Set<string>;
  readonly actorTicks: Set<string>;
  readonly ramImpacts: Set<string>;
  readonly grapples: Set<string>;
  revision: number;
}

const steps = new WeakMap<SharedFieldCombatWorld, FieldContactStep>();

function step(world: SharedFieldCombatWorld): FieldContactStep {
  let entry = steps.get(world);
  if (!entry) {
    entry = {
      sources: new Map(),
      claimed: new Set(),
      asteroidImpacts: new Set(),
      actorTicks: new Set(),
      ramImpacts: new Set(),
      grapples: new Set(),
      revision: 0,
    };
    steps.set(world, entry);
  }
  return entry;
}

export function contactPairKey(first: string, second: string): string {
  return JSON.stringify(first < second ? [first, second] : [second, first]);
}

export function claimContactPair(pairs: Set<string>, first: string, second: string): boolean {
  const key = contactPairKey(first, second);
  if (pairs.has(key)) return false;
  pairs.add(key);
  return true;
}

export type AsteroidImpactClaim = (shipId: string, asteroidId: string) => boolean;

/** Ordered, typed pair identity: a rock cannot alias a ship-pair claim. */
export function claimAsteroidImpactPair(
  pairs: Set<string>,
  shipId: string,
  asteroidId: string
): boolean {
  const key = JSON.stringify([shipId, asteroidId]);
  if (pairs.has(key)) return false;
  pairs.add(key);
  return true;
}

export function claimFieldAsteroidImpact(
  world: SharedFieldCombatWorld,
  shipId: string,
  asteroidId: string
): boolean {
  return claimAsteroidImpactPair(step(world).asteroidImpacts, shipId, asteroidId);
}

/** Start one authoritative field step and clear its actor/contact claims. */
export function beginFieldCombatStep(world: SharedFieldCombatWorld): void {
  world.advanced = false;
  const entry = step(world);
  entry.sources.clear();
  entry.claimed.clear();
  entry.asteroidImpacts.clear();
  entry.actorTicks.clear();
  entry.ramImpacts.clear();
  entry.grapples.clear();
}

/** Only the campaign's explicit step boundary enables shared claims. */
export function hasFieldContactStep(world?: SharedFieldCombatWorld): boolean {
  return Boolean(world && steps.has(world));
}

export function registerFieldCombatActors(
  world: SharedFieldCombatWorld,
  actors: ActorSource,
  escaped: IsEscaped
): void {
  step(world).sources.set(actors, escaped);
}

/** Return owning actors, never field mirrors or copies. */
export function fieldCombatActors(
  world: SharedFieldCombatWorld
): ReadonlyMap<string, MutableCombatant> {
  const result = new Map<string, MutableCombatant>();
  for (const [actors, escaped] of step(world).sources) {
    for (const actor of actors) {
      const id = actor.setup.id;
      if (actor.hullHp <= 0 || escaped(id)) continue;
      result.set(id, actor);
    }
  }
  return result;
}

/** Single-ID lookup for the collision hot path, without rebuilding a map. */
export function fieldCombatActor(
  world: SharedFieldCombatWorld,
  id: string
): MutableCombatant | undefined {
  let result: MutableCombatant | undefined;
  for (const [actors, escaped] of step(world).sources) {
    const actor = actors.find((entry) => entry.setup.id === id);
    if (actor && actor.hullHp > 0 && !escaped(id)) result = actor;
  }
  return result;
}

export function fieldCombatOwnsId(world: SharedFieldCombatWorld, id: string): boolean {
  for (const actors of step(world).sources.keys()) {
    if (actors.some((actor) => actor.setup.id === id)) return true;
  }
  return false;
}

export function fieldCombatOwnedIds(world: SharedFieldCombatWorld): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const actors of step(world).sources.keys()) {
    for (const actor of actors) ids.add(actor.setup.id);
  }
  return ids;
}

export function claimFieldContact(
  world: SharedFieldCombatWorld,
  first: string,
  second: string
): boolean {
  return claimContactPair(step(world).claimed, first, second);
}

/** The same ID can be referenced by multiple services, but can advance only once. */
export function claimFieldActorTick(world: SharedFieldCombatWorld, id: string): boolean {
  const claimed = step(world).actorTicks;
  if (claimed.has(id)) return false;
  claimed.add(id);
  return true;
}

export function claimFieldRamImpact(
  world: SharedFieldCombatWorld,
  first: string,
  second: string
): boolean {
  return claimContactPair(step(world).ramImpacts, first, second);
}

export function claimFieldGrapple(
  world: SharedFieldCombatWorld,
  first: string,
  second: string
): boolean {
  return claimContactPair(step(world).grapples, first, second);
}

export function fieldContactRevision(world?: SharedFieldCombatWorld): number {
  return world ? (steps.get(world)?.revision ?? 0) : 0;
}

export function recordForeignContact(world: SharedFieldCombatWorld): void {
  step(world).revision += 1;
}
