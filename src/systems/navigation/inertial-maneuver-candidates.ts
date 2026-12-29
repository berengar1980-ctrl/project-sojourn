import type { PhysicalShipState } from '../../core/physical-ship-state';
import type { ShipFlightPerformance } from '../../core/ship-flight-physics';
import type { FlightCommand, FlightManeuver } from '../../core/inertial-navigation-types';

/** Append the original candidate commands without changing their search order. */
export function addDriveCandidates(
  commands: FlightManeuver[],
  bearing: number,
  speed: number,
  offsets: readonly number[]
): void {
  for (const offset of offsets) {
    commands.push({ kind: 'drive', heading: bearing + offset, speed });
    commands.push({ kind: 'drive', heading: bearing + offset, speed: speed * 0.55 });
  }
}

export function addCompositeCandidates(
  commands: FlightManeuver[],
  ship: PhysicalShipState,
  performance: ShipFlightPerformance,
  bearing: number,
  speed: number
): void {
  const drive: FlightCommand = { kind: 'drive', heading: bearing, speed };
  for (const offset of [-0.75, 0.75]) {
    const heading = bearing + offset;
    const direction = { x: Math.cos(heading), y: Math.sin(heading) };
    const first: FlightCommand = { kind: 'drive', heading, speed };
    commands.push({ kind: 'sequence', first, second: drive, switchSeconds: 1.2 });
    commands.push({
      kind: 'turn-translate',
      heading: bearing,
      direction,
      speed: Math.min(speed, performance.combatSpeed * 0.4),
    });
  }
  commands.push({ kind: 'sequence', first: { kind: 'coast' }, second: drive, switchSeconds: 0.8 });
  const velocity = ship.velocity;
  if (Math.hypot(velocity.x, velocity.y) < 1) return;
  const reverseHeading = Math.atan2(-velocity.y, -velocity.x);
  const angle = Math.atan2(
    Math.sin(reverseHeading - ship.headingRadians),
    Math.cos(reverseHeading - ship.headingRadians)
  );
  commands.push({
    kind: 'sequence',
    first: { kind: 'turn', heading: reverseHeading },
    second: { kind: 'brake' },
    switchSeconds: Math.abs(angle) / Math.max(0.01, performance.turnRateRadiansPerSecond),
  });
}
