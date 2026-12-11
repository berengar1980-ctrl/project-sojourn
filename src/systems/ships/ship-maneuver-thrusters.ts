import type { ShipHardpoints, ShipManeuverThruster } from '../../core/ship-types';

const REVERSE_REFERENCE_SPEED = 18;

export interface ManeuverDemand {
  readonly turnRateRadiansPerSecond: number;
  readonly angularThrust: number;
  readonly lateralThrust: number;
  readonly longitudinalThrust: number;
  readonly cruiseThrust?: boolean;
  readonly lateralCruiseThrust?: number;
  /** A small physical station-keeping impulse, not a main-engine command. */
  readonly rcsOnly?: boolean;
}

export interface ManeuverThrusterBurst {
  readonly id: string;
  readonly intensity: number;
}

export function mainEngineThrust(demand: {
  readonly longitudinalThrust?: number;
  readonly cruiseThrust?: boolean;
  readonly rcsOnly?: boolean;
}): number {
  const delivered = demand.longitudinalThrust ?? 0;
  if (demand.rcsOnly || delivered < -0.02) return 0;
  const floor = demand.cruiseThrust ? 0.4 : 0;
  const thrust = Math.max(floor, Math.min(1, delivered));
  return thrust <= 0.01 ? 0 : thrust;
}

function torqueSign(thruster: ShipManeuverThruster, source: ShipHardpoints): number {
  const leverX = thruster.x - source.pivot.x;
  const leverY = thruster.y - source.pivot.y;
  return Math.sign(leverX * thruster.forceY - leverY * thruster.forceX);
}

function isAxialThruster(thruster: ShipManeuverThruster): boolean {
  return Math.abs(thruster.forceX) > Math.abs(thruster.forceY);
}

export function longitudinalManeuverDemand(speed: number): number {
  if (speed >= -0.5) return 0;
  return Math.max(-1, Math.min(0, speed / REVERSE_REFERENCE_SPEED));
}

/** A turn owns the lateral jets, including unpowered angular coast. */
export function hasRotationDemand(demand: ManeuverDemand): boolean {
  if (demand.rcsOnly) return Math.abs(demand.angularThrust) > 0.005;
  return Math.abs(demand.angularThrust) > 0.02 || Math.abs(demand.turnRateRadiansPerSecond) > 0.01;
}

function demandForThruster(
  thruster: ShipManeuverThruster,
  source: ShipHardpoints,
  demand: ManeuverDemand,
  turn: number
): number {
  if (isAxialThruster(thruster)) {
    const longitudinal = demand.longitudinalThrust;
    // A fitted main engine owns normal forward thrust; never double-fire rear RCS.
    if (longitudinal > 0 && source.engines?.length && !demand.rcsOnly) return 0;
    return Math.max(0, Math.min(1, longitudinal * Math.sign(thruster.forceX)));
  }

  const translation = demand.lateralThrust * Math.sign(thruster.forceY);
  const rotation = turn * torqueSign(thruster, source);
  // Ordinary heading corrections keep diagonal priority; deliberate lateral travel
  // combines its force with the requested torque, cancelling opposing demands.
  const combined = rotation + (demand.lateralCruiseThrust ? translation : 0);
  const command = hasRotationDemand(demand) ? combined : translation;
  return Math.max(0, Math.min(1, command));
}

export function activeManeuverThrusterBursts(
  source: ShipHardpoints,
  demand: ManeuverDemand,
  _timeSeconds: number
): readonly ManeuverThrusterBurst[] {
  const travel = demand.lateralCruiseThrust ?? 0;
  const lateral = demand.lateralThrust;
  const aligned = Math.abs(lateral) <= 0.02 || Math.sign(lateral) === Math.sign(travel);
  if (travel && Math.abs(lateral) < Math.abs(travel) && aligned) {
    demand = { ...demand, lateralThrust: travel };
  }
  const turn = demand.angularThrust;
  const threshold = demand.rcsOnly ? 0.005 : hasRotationDemand(demand) ? 0.02 : 0.08;
  return source.maneuverThrusters.flatMap((thruster) => {
    const intensity = demandForThruster(thruster, source, demand, turn);
    if (intensity <= threshold) return [];
    return [{ id: thruster.id, intensity }];
  });
}

/** Bridge brief telemetry gaps for presentation only, never for physical thrust. */
const THRUST_RELEASE_SECONDS = 0.25;

class ThrustChannel {
  private value = 0;
  private until = -Infinity;

  update(value: number, threshold: number, now: number): number {
    if (Math.abs(value) > threshold) {
      this.value = value;
      this.until = now + THRUST_RELEASE_SECONDS;
      return value;
    }
    if (value !== 0 && Math.sign(value) !== Math.sign(this.value)) this.reset();
    return now < this.until ? this.value : value;
  }

  reset(): void {
    this.value = 0;
    this.until = -Infinity;
  }
}

/** One signed, per-ship presentation envelope shared by visuals and cockpit audio. */
export class ThrusterPresentation {
  private readonly angular = new ThrustChannel();
  private readonly lateral = new ThrustChannel();
  private readonly longitudinal = new ThrustChannel();
  private source: ShipHardpoints | undefined;
  private lastTime = -Infinity;

  update(source: ShipHardpoints, demand: ManeuverDemand, now: number): ManeuverDemand {
    if (
      source !== this.source ||
      now < this.lastTime ||
      now - this.lastTime > THRUST_RELEASE_SECONDS
    )
      this.reset();
    this.source = source;
    this.lastTime = now;
    if (demand.rcsOnly) {
      this.reset();
      return demand;
    }

    // A genuine change from turning to translation must not retain the old diagonal pair.
    if (!hasRotationDemand(demand) && Math.abs(demand.lateralThrust) > 0.08) this.angular.reset();
    const angularThrust = this.angular.update(demand.angularThrust, 0.02, now);
    const turning = hasRotationDemand({ ...demand, angularThrust });
    const turningOnly = turning && !demand.lateralCruiseThrust;
    const steadyTravel = demand.lateralCruiseThrust && Math.abs(demand.lateralThrust) <= 0.02;
    if (turningOnly || steadyTravel) this.lateral.reset();
    const lateralThrust = turningOnly
      ? demand.lateralThrust
      : this.lateral.update(demand.lateralThrust, 0.08, now);
    const threshold =
      demand.longitudinalThrust > 0 && source.engines?.length ? 0.01 : turning ? 0.02 : 0.08;
    // Braking must extinguish the drive immediately, including small sign changes.
    if (demand.longitudinalThrust < -0.02) this.longitudinal.reset();
    const longitudinalThrust = this.longitudinal.update(demand.longitudinalThrust, threshold, now);
    return { ...demand, angularThrust, lateralThrust, longitudinalThrust };
  }

  reset(): void {
    this.angular.reset();
    this.lateral.reset();
    this.longitudinal.reset();
    this.source = undefined;
    this.lastTime = -Infinity;
  }
}
