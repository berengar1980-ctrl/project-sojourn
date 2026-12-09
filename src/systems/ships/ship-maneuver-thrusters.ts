import type { ShipHardpoints, ShipManeuverThruster } from '../../core/ship-types';

const REVERSE_REFERENCE_SPEED = 18;

export interface ManeuverDemand {
  readonly turnRateRadiansPerSecond: number;
  readonly angularThrust: number;
  readonly lateralThrust: number;
  readonly longitudinalThrust: number;
  /** A small physical station-keeping impulse, not a main-engine command. */
  readonly rcsOnly?: boolean;
}

export interface ManeuverThrusterBurst {
  readonly id: string;
  readonly intensity: number;
}

export function mainEngineThrust(demand: {
  readonly longitudinalThrust?: number;
  readonly rcsOnly?: boolean;
}): number {
  const thrust = Math.max(0, Math.min(1, demand.longitudinalThrust ?? 0));
  return demand.rcsOnly || thrust <= 0.01 ? 0 : thrust;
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

/** A turn owns the lateral jets, including the coast between its pulses. */
export function hasRotationDemand(demand: ManeuverDemand): boolean {
  if (demand.rcsOnly) return Math.abs(demand.angularThrust) > 0.005;
  return Math.abs(demand.angularThrust) > 0.02 || Math.abs(demand.turnRateRadiansPerSecond) > 0.01;
}

/** Rotation uses short, synchronized diagonal pulses; translation is sustained. */
function turnPulse(demand: ManeuverDemand, timeSeconds: number): number {
  const turn = demand.angularThrust;
  if (demand.rcsOnly) return turn; // Idle already supplies real short impulses.
  const intensity = Math.abs(turn);
  if (intensity <= 0.02) return 0;
  const frequency = intensity < 0.32 ? 1 : 1.6;
  const cycle = timeSeconds * frequency;
  const duty = intensity < 0.32 ? 0.12 : 0.24;
  return cycle - Math.floor(cycle) < duty ? turn : 0;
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

  // Turning takes precedence over lateral velocity corrections. Never switch
  // to a same-side translation pair in the off phase of a rotational pulse.
  const command = hasRotationDemand(demand)
    ? turn * torqueSign(thruster, source)
    : demand.lateralThrust * Math.sign(thruster.forceY);
  return Math.max(0, Math.min(1, command));
}

export function activeManeuverThrusterBursts(
  source: ShipHardpoints,
  demand: ManeuverDemand,
  timeSeconds: number
): readonly ManeuverThrusterBurst[] {
  const turn = turnPulse(demand, timeSeconds);
  const threshold = demand.rcsOnly ? 0.005 : hasRotationDemand(demand) ? 0.02 : 0.08;
  return source.maneuverThrusters.flatMap((thruster) => {
    const intensity = demandForThruster(thruster, source, demand, turn);
    if (intensity <= threshold) return [];
    return [{ id: thruster.id, intensity }];
  });
}
