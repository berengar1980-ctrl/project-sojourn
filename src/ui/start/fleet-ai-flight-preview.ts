import {
  applyShipVelocityCommand,
  brakeShip,
  turnShipTowardHeading,
  advanceShipDrift,
  BOOST_DURATION_SECONDS,
  BOOST_COOLDOWN_SECONDS,
  type ShipFlightPerformance,
} from '../../core/ship-flight-physics';
import type { PhysicalShipState } from '../../core/physical-ship-state';
import { COMBAT_STEP_SECONDS } from '../../core/simulation-step';

function pose(speed: number): PhysicalShipState {
  return {
    position: { x: 0, y: 0 },
    velocity: { x: speed, y: 0 },
    headingRadians: 0,
    turnRateRadiansPerSecond: 0,
    angularThrust: 0,
    longitudinalThrust: 0,
    lateralThrust: 0,
  };
}

function measure(advance: () => void, done: () => boolean): number {
  let steps = 0;
  while (!done() && steps < 1000) {
    advance();
    steps++;
  }
  return steps * COMBAT_STEP_SECONDS;
}

const rounded = (number: number) => Math.round(number * 100) / 100;

/** Detached, ideal open-space measurement through the same shared flight primitives. */
export function previewFleetFlight(performance: ShipFlightPerformance) {
  const accelerate = pose(0);
  const brake = pose(performance.combatSpeed);
  const turn = pose(performance.combatSpeed);
  const accelerationSeconds = measure(
    () =>
      applyShipVelocityCommand(accelerate, {
        direction: { x: 1, y: 0 },
        targetSpeed: performance.combatSpeed,
        acceleration: performance.accelerationMetersPerSecond2,
        deltaSeconds: COMBAT_STEP_SECONDS,
      }),
    () => Math.hypot(accelerate.velocity.x, accelerate.velocity.y) >= performance.combatSpeed - 0.01
  );
  const brakeSeconds = measure(
    () => brakeShip(brake, COMBAT_STEP_SECONDS, performance),
    () => Math.hypot(brake.velocity.x, brake.velocity.y) < 0.01
  );
  let remaining = Math.PI;
  const turnSeconds = measure(
    () => {
      remaining = turnShipTowardHeading(
        turn,
        Math.PI,
        performance.turnRateRadiansPerSecond,
        COMBAT_STEP_SECONDS
      );
      advanceShipDrift(turn, COMBAT_STEP_SECONDS);
    },
    () => Math.abs(remaining) < 0.001
  );
  return {
    conditions:
      'ideal open space, healthy power/engine, no boost, no obstacles; turn test coasts without translation thrust',
    accelerationSeconds: rounded(accelerationSeconds),
    brakeSeconds: rounded(brakeSeconds),
    stoppingDistanceMeters: rounded(Math.hypot(brake.position.x, brake.position.y)),
    turn180Seconds: rounded(turnSeconds),
    coastDuring180Meters: rounded(Math.hypot(turn.position.x, turn.position.y)),
    boostDurationSeconds: BOOST_DURATION_SECONDS,
    boostCooldownSeconds: BOOST_COOLDOWN_SECONDS,
  };
}
