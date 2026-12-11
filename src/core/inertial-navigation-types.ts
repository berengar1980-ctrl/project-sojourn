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
