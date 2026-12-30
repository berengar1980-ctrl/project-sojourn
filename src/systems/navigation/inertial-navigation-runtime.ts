import { emergencyPerformance } from '../../core/ship-flight-performance';
import type { WorldPoint } from '../../core/world-types';
import {
  advanceManeuverSequence,
  advanceFlightManeuver,
  detachedFlightPerformance,
  planFlightManeuver,
  type ManeuverPlanningInput,
  type ManeuverPlan,
} from './inertial-maneuver-planner';
import { brakeShip, previewFlightContact } from '../../core/ship-flight-physics';
import { recoveryGoal, waitingGoal } from './inertial-navigation-goal';
import type { InertialPlanningBudget } from './inertial-planning-budget';

import type { InertialNavigationCheckpoint } from '../../core/inertial-navigation-types';
export type { InertialNavigationCheckpoint } from '../../core/inertial-navigation-types';

const EMPTY_TRAJECTORY: readonly WorldPoint[] = [];

/** Command clock; predicted points are never steering inputs. */
export class InertialNavigationRuntime {
  private plan: ManeuverPlan | undefined;
  private elapsed = 0;
  private checks = 0;
  private planningCount = 0;
  private changeCount = 0;
  private commandKind = '';
  private stall = 0;
  private escape: WorldPoint | undefined;
  private escapeAge = 0;
  private waiting = false;
  private recoveries = 0;

  constructor(private readonly phase = 0) {}

  exportState(): InertialNavigationCheckpoint {
    const plan = this.plan;
    return {
      ...(plan
        ? {
            plan: {
              maneuver: plan.maneuver,
              trajectory: plan.trajectory,
              safe: plan.safe,
              durationSeconds: plan.durationSeconds,
              ...(plan.contactSeconds !== undefined ? { contactSeconds: plan.contactSeconds } : {}),
            },
          }
        : {}),
      elapsed: this.elapsed,
      checks: this.checks,
      stall: this.stall,
      ...(this.escape ? { escape: this.escape } : {}),
      escapeAge: this.escapeAge,
      waiting: this.waiting,
    };
  }

  restoreState(state: InertialNavigationCheckpoint): void {
    this.reset();
    this.plan = state.plan ? { ...state.plan, score: 0 } : undefined;
    this.elapsed = state.elapsed;
    this.checks = state.checks;
    this.stall = state.stall;
    this.escape = state.escape;
    this.escapeAge = state.escapeAge;
    this.waiting = state.waiting;
  }

  diagnostics() {
    return {
      plans: this.planningCount,
      changes: this.changeCount,
      kind: this.commandKind,
      recoveries: this.recoveries,
      waiting: this.waiting,
    };
  }

  reset(): void {
    this.plan = undefined;
    this.elapsed = 0;
    this.checks = 0;
    this.planningCount = 0;
    this.changeCount = 0;
    this.commandKind = '';
    this.stall = 0;
    this.escape = undefined;
    this.escapeAge = 0;
    this.waiting = false;
    this.recoveries = 0;
  }

  advance(
    input: ManeuverPlanningInput,
    seconds: number,
    budget?: InertialPlanningBudget,
    includeTrajectory = true
  ): readonly WorldPoint[] {
    if (seconds <= 0)
      return includeTrajectory ? (this.plan?.trajectory ?? EMPTY_TRAJECTORY) : EMPTY_TRAJECTORY;
    const planned = this.advanceStep(input, seconds, budget);
    if (!includeTrajectory) return EMPTY_TRAJECTORY;
    const plan = planned ? this.plan : undefined;
    if (!plan) return [{ ...input.ship.position }];
    const index = Math.min(plan.trajectory.length, Math.ceil(this.elapsed / 0.05));
    return [{ ...input.ship.position }, ...plan.trajectory.slice(index + 1)];
  }

  private advanceStep(
    input: ManeuverPlanningInput,
    seconds: number,
    budget?: InertialPlanningBudget
  ): boolean {
    const emergency = emergencyPerformance(input.performance);
    if (emergency) {
      const result = this.advanceStep({ ...input, performance: emergency }, seconds, budget);
      input.ship.rcsOnly = true;
      delete input.ship.cruiseThrust;
      return result;
    }
    if (this.advanceDisabledDrive(input, seconds)) return false;
    input = this.resolveGoal(input, seconds);
    const ship = input.ship;
    const distance = Math.hypot(input.target.x - ship.position.x, input.target.y - ship.position.y);
    // A fast committed ram can cross an entire hull during a routine 0.6 s
    // command. Re-plan sooner only near its moving intercept, with the same budget.
    const interval =
      input.committedImpact && distance < 300
        ? 0.16
        : distance < 35
          ? 0.15
          : 0.6 + Math.max(0, Math.min(0.15, this.phase));
    const routineInterval = input.backgroundSearch && distance >= 35 ? interval * 2 : interval;
    this.checks++;
    const urgent = this.plan ? this.contactAhead(input) : this.contactWhileWaiting(input);
    if (this.holdWaitingPosition(input, seconds, distance, urgent)) {
      return false;
    }
    const due = !this.plan || this.elapsed >= routineInterval;
    if ((urgent || due) && (!budget || budget.claim(urgent))) {
      this.plan = planFlightManeuver({
        ...input,
        ...(this.plan
          ? { previous: this.plan.maneuver, previousElapsedSeconds: this.elapsed }
          : {}),
        horizonSeconds: distance < 35 ? 1 : 3,
      });
      this.elapsed = 0;
      this.planningCount++;
    }
    const plan = this.plan;
    if (!plan) {
      brakeShip(ship, seconds, input.performance, input.bounds);
      this.commandKind = 'brake';
      return false;
    }
    this.noteCommandKind(plan);
    advanceManeuverSequence(
      ship,
      plan.maneuver,
      input.performance,
      this.elapsed,
      seconds,
      input.bounds
    );
    this.presentExecutedManeuver(input, plan, seconds);
    this.elapsed += seconds;
    return true;
  }

  private presentExecutedManeuver(
    input: ManeuverPlanningInput,
    plan: ManeuverPlan,
    seconds: number
  ): void {
    const maneuver = plan.maneuver;
    const last =
      maneuver.kind === 'sequence'
        ? this.elapsed + seconds > maneuver.switchSeconds
          ? maneuver.second
          : maneuver.first
        : maneuver;
    if (last.kind === 'coast') this.presentTravelCoast(input);
  }

  /** Keep travel effects visible during an aligned coast without applying force. */
  private presentTravelCoast(input: ManeuverPlanningInput): void {
    const { ship, performance, target } = input;
    const speed = Math.hypot(ship.velocity.x, ship.velocity.y);
    const dx = target.x - ship.position.x;
    const dy = target.y - ship.position.y;
    const distance = Math.hypot(dx, dy);
    if (speed < 2 || distance < 1) return;
    if (
      !input.continuousFlight &&
      distance <= speed ** 2 / Math.max(1, 2 * performance.accelerationMetersPerSecond2) + 2
    )
      return;
    if ((ship.velocity.x * dx + ship.velocity.y * dy) / (speed * distance) < 0.94) return;
    const forward =
      (Math.cos(ship.headingRadians) * ship.velocity.x +
        Math.sin(ship.headingRadians) * ship.velocity.y) /
      speed;
    const side =
      (-Math.sin(ship.headingRadians) * ship.velocity.x +
        Math.cos(ship.headingRadians) * ship.velocity.y) /
      speed;
    if (forward >= 0.94) ship.cruiseThrust = true;
    else if (Math.abs(side) >= 0.94) ship.lateralCruiseThrust = Math.sign(side) * 0.18;
  }

  private noteCommandKind(plan: ManeuverPlan): void {
    const maneuver = plan.maneuver;
    const kind =
      maneuver.kind === 'sequence'
        ? this.elapsed < maneuver.switchSeconds
          ? maneuver.first.kind
          : maneuver.second.kind
        : maneuver.kind;
    if (kind !== this.commandKind) this.changeCount++;
    this.commandKind = kind;
  }

  private advanceDisabledDrive(input: ManeuverPlanningInput, seconds: number): boolean {
    const authority = input.performance.authority;
    if (authority && (!authority.engineAvailable || !authority.powerAvailable)) {
      // A disabled main drive cannot execute a translation plan, but a powered
      // attitude controller can still turn toward the current order.
      this.reset();
      const heading =
        input.preferredHeading ??
        Math.atan2(input.target.y - input.ship.position.y, input.target.x - input.ship.position.x);
      advanceFlightManeuver(
        input.ship,
        authority.powerAvailable && !input.performance.omnidirectional
          ? { kind: 'turn', heading }
          : { kind: 'brake' },
        input.performance,
        seconds,
        input.bounds
      );
      return true;
    }
    return false;
  }

  private holdWaitingPosition(
    input: ManeuverPlanningInput,
    seconds: number,
    distance: number,
    urgent: boolean
  ): boolean {
    const ship = input.ship;
    if (
      !this.waiting ||
      distance >= 0.5 ||
      Math.hypot(ship.velocity.x, ship.velocity.y) >= 0.1 ||
      urgent ||
      this.contactWhileWaiting(input)
    ) {
      return false;
    }
    brakeShip(ship, seconds, input.performance, input.bounds);
    this.commandKind = 'brake';
    this.plan = undefined;
    return true;
  }

  private resolveGoal(input: ManeuverPlanningInput, seconds: number): ManeuverPlanningInput {
    const ship = input.ship;
    if (input.committedImpact) return input;
    const occupied =
      !input.continuousFlight &&
      input.obstacles.some(
        (body) =>
          Math.hypot(input.target.x - body.position.x, input.target.y - body.position.y) <
          body.radius + input.clearance + 2
      );
    if (occupied !== this.waiting) {
      this.waiting = occupied;
      this.escape = undefined;
      this.plan = undefined;
    }
    if (occupied && (!this.escape || this.escapeAge >= 2)) {
      this.escape = waitingGoal(input);
      this.escapeAge = 0;
      this.plan = undefined;
    }
    this.escapeAge += seconds;
    if (!occupied && this.escape) {
      const gap = Math.hypot(ship.position.x - this.escape.x, ship.position.y - this.escape.y);
      if (gap < 18 || this.escapeAge > 12) {
        this.escape = undefined;
        this.plan = undefined;
        this.stall = 0;
      }
    }
    const distance = Math.hypot(ship.position.x - input.target.x, ship.position.y - input.target.y);
    const speed = Math.hypot(ship.velocity.x, ship.velocity.y);
    this.stall = !occupied && distance > 35 && speed < 1 ? this.stall + seconds : 0;
    if (!occupied && !this.escape && this.stall >= 1.5) {
      this.escape = recoveryGoal(input);
      this.escapeAge = 0;
      this.stall = 0;
      if (this.escape) {
        this.recoveries++;
        this.plan = undefined;
      }
    }
    return this.escape ? { ...input, target: this.escape } : input;
  }

  private contactWhileWaiting(input: ManeuverPlanningInput): boolean {
    const performance = detachedFlightPerformance(input.performance);
    return !!previewFlightContact(
      input.ship,
      input.obstacles,
      input.clearance,
      input.performance.combatSpeed * (input.performance.maneuver?.boostActive ? 1.65 : 1.05),
      (trial, seconds) => brakeShip(trial, seconds, performance, input.bounds),
      0.6
    );
  }

  private contactAhead(input: ManeuverPlanningInput): boolean {
    const plan = this.plan;
    if (!plan) return true;
    // Every tick checks immediate motion; the longer lookahead is amortized.
    const horizon = this.checks % 3 === 0 ? 0.6 : 0.16;
    let elapsed = this.elapsed;
    const performance = detachedFlightPerformance(input.performance);
    return !!previewFlightContact(
      input.ship,
      input.obstacles,
      input.clearance,
      input.performance.combatSpeed * (input.performance.maneuver?.boostActive ? 1.65 : 1.05),
      (trial, seconds) => {
        advanceManeuverSequence(trial, plan.maneuver, performance, elapsed, seconds, input.bounds);
        elapsed += seconds;
      },
      horizon
    );
  }
}
