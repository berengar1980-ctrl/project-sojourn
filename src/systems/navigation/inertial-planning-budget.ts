/** Shared per-tick allowance for routine planning, not collision emergencies. */
export const MAX_INERTIAL_FLEET_SHIPS = 20;

export class InertialPlanningBudget {
  private remaining = 0;
  private used = 0;
  private emergency = 0;

  constructor(private readonly routineLimit = 3) {}

  beginTick(): void {
    this.remaining = Math.max(1, this.routineLimit);
    this.used = 0;
    this.emergency = 0;
  }

  claim(urgent = false): boolean {
    if (urgent) {
      this.emergency++;
      return true;
    }
    if (this.remaining <= 0) return false;
    this.remaining--;
    this.used++;
    return true;
  }

  diagnostics() {
    return { routine: this.used, emergency: this.emergency };
  }
}

// Background field batches are synchronous. Scope the shared allowance to the
// existing campaign tick, without changing visible scene or combat commands.
let backgroundBudget: InertialPlanningBudget | undefined;

export function currentBackgroundPlanningBudget(): InertialPlanningBudget | undefined {
  return backgroundBudget;
}

export function withBackgroundPlanningBudget<T>(
  budget: InertialPlanningBudget,
  advance: () => T
): T {
  const previous = backgroundBudget;
  backgroundBudget = budget;
  try {
    return advance();
  } finally {
    backgroundBudget = previous;
  }
}
