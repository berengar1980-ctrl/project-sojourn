/** The mode is derived from player relevance, never saved as world state. */
export type FieldSimulationLod = 'abstract' | 'warm' | 'visible';

export function fieldSimulationLod(
  locationId: string,
  visibleLocationId: string | null,
  warmLocationId: string | null
): FieldSimulationLod {
  if (locationId === visibleLocationId) return 'visible';
  return locationId === warmLocationId ? 'warm' : 'abstract';
}

// Synchronous field ticks borrow the policy. There is no second NPC registry,
// timer or asynchronous work queue that could advance an actor twice.
let currentLod: FieldSimulationLod = 'visible';

export function currentFieldSimulationLod(): FieldSimulationLod {
  return currentLod;
}

export function withFieldSimulationLod<T>(lod: FieldSimulationLod, advance: () => T): T {
  const previous = currentLod;
  currentLod = lod;
  try {
    return advance();
  } finally {
    currentLod = previous;
  }
}

/** Abstract workers retain elapsed game time but need fewer decision/contact passes. */
export const ABSTRACT_FIELD_STEP_SECONDS = 0.25;

export function fieldWorkerStepLimit(physicalLimit: number): number {
  return currentLod === 'abstract' ? ABSTRACT_FIELD_STEP_SECONDS : physicalLimit;
}
