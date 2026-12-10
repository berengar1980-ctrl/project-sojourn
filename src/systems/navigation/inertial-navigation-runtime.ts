import type { WorldPoint } from '../../core/world-types';
import {
  advanceManeuverSequence,
  planFlightManeuver,
  type ManeuverPlanningInput,
  type ManeuverPlan,
} from './inertial-maneuver-planner';
import { previewFlightContact } from '../../core/ship-flight-physics';

/** Transient command clock; the predicted points are never steering inputs. */
export class InertialNavigationRuntime {
  private plan: ManeuverPlan | undefined;
  private elapsed = 0;

  reset(): void {
    this.plan = undefined;
    this.elapsed = 0;
  }

  advance(input: ManeuverPlanningInput, seconds: number): readonly WorldPoint[] {
    if (seconds <= 0) return this.plan?.trajectory ?? [];
    const ship = input.ship;
    const distance = Math.hypot(input.target.x - ship.position.x, input.target.y - ship.position.y);
    const interval = distance < 35 ? 0.15 : 0.6;
    if (!this.plan || this.elapsed >= interval || this.contactAhead(input)) {
      this.plan = planFlightManeuver({
        ...input,
        ...(this.plan ? { previous: this.plan.maneuver, previousElapsedSeconds: this.elapsed } : {}),
        horizonSeconds: distance < 35 ? 1 : 3,
      });
      this.elapsed = 0;
    }
    const plan = this.plan;
    advanceManeuverSequence(
      ship,
      plan.maneuver,
      input.performance,
      this.elapsed,
      seconds,
      input.bounds
    );
    this.elapsed += seconds;
    const index = Math.min(plan.trajectory.length, Math.ceil(this.elapsed / 0.05));
    return [{ ...ship.position }, ...plan.trajectory.slice(index + 1)];
  }

  private contactAhead(input: ManeuverPlanningInput): boolean {
    const plan = this.plan;
    if (!plan) return true;
    let elapsed = this.elapsed;
    return !!previewFlightContact(
      input.ship,
      input.obstacles,
      input.clearance,
      input.performance.combatSpeed,
      (trial, seconds) => {
        advanceManeuverSequence(
          trial,
          plan.maneuver,
          input.performance,
          elapsed,
          seconds,
          input.bounds
        );
        elapsed += seconds;
      },
      0.6
    );
  }
}
