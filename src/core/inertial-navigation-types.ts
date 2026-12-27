import type { WorldPoint } from './world-types';

export type FlightCommand =
  | { readonly kind: 'drive'; readonly heading: number; readonly speed: number }
  | { readonly kind: 'translate'; readonly direction: WorldPoint; readonly speed: number }
  | { readonly kind: 'turn'; readonly heading: number }
  | {
      readonly kind: 'turn-translate';
      readonly heading: number;
      readonly direction: WorldPoint;
      readonly speed: number;
    }
  | { readonly kind: 'coast' }
  | { readonly kind: 'brake' };

export interface FlightManeuverSequence {
  readonly kind: 'sequence';
  readonly first: FlightCommand;
  readonly second: FlightCommand;
  readonly switchSeconds: number;
}

export type FlightManeuver = FlightCommand | FlightManeuverSequence;

export interface FlightForecastSample {
  readonly seconds: number;
  readonly position: WorldPoint;
  readonly velocity: WorldPoint;
  readonly headingRadians: number;
}

/** Optional goal utility; the same commands, swept contacts and integrator remain authoritative. */
export interface FlightManeuverPreference {
  readonly commands: () => readonly FlightManeuver[];
  readonly routeWeight: number;
  readonly score: (samples: readonly FlightForecastSample[]) => number;
  /** Optional tactical tiebreaker for equally imminent unavoidable contacts. */
  readonly contactScore?: (sample: FlightForecastSample) => number;
}

export interface FlightPlanCheckpoint {
  readonly maneuver: FlightManeuver;
  readonly trajectory: readonly WorldPoint[];
  readonly safe: boolean;
  readonly contactSeconds?: number;
  readonly durationSeconds: number;
}

export interface InertialNavigationCheckpoint {
  readonly plan?: FlightPlanCheckpoint;
  readonly elapsed: number;
  readonly checks: number;
  readonly stall: number;
  readonly escape?: WorldPoint;
  readonly escapeAge: number;
  readonly waiting: boolean;
}
