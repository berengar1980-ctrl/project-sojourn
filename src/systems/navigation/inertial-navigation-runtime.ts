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
  private checks = 0;
  private planningCount = 0;
  private changeCount = 0;
  private commandKind = '';

  constructor(private readonly phase = 0) {}

  diagnostics() {
    return {
      plans: this.planningCount,
      changes: this.changeCount,
      kind: this.commandKind,
    };
  }

  reset(): void {
    this.plan = undefined;
    this.elapsed = 0;
    this.checks = 0;
    this.planningCount = 0;
    this.changeCount = 0;
    this.commandKind = '';
  }

  advance(input: ManeuverPlanningInput, seconds: number): readonly WorldPoint[] {
    if (seconds <= 0) return this.plan?.trajectory ?? [];
    const ship = input.ship;
    const distance = Math.hypot(input.target.x - ship.position.x, input.target.y - ship.position.y);
    const interval = distance < 35 ? 0.15 : 0.6 + Math.max(0, Math.min(0.15, this.phase));
    this.checks++;
    if (!this.plan || this.elapsed >= interval || this.contactAhead(input)) {
      this.plan = planFlightManeuver({
        ...input,
        ...(this.plan ? { previous: this.plan.maneuver, previousElapsedSeconds: this.elapsed } : {}),
        horizonSeconds: distance < 35 ? 1 : 3,
      });
      this.elapsed = 0;
      this.planningCount++;
    }
    const plan = this.plan;
    const maneuver = plan.maneuver;
    const kind =
      maneuver.kind === 'sequence'
        ? (this.elapsed < maneuver.switchSeconds ? maneuver.first.kind : maneuver.second.kind)
        : maneuver.kind;
    if (kind !== this.commandKind) this.changeCount++;
    this.commandKind = kind;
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
    // Every tick checks immediate motion; the longer lookahead is amortized.
    const horizon = this.checks % 3 === 0 ? 0.6 : 0.16;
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
      horizon
    );
  }
}
