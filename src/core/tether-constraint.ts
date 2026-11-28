export type TetherVelocityPolicy = 'signed' | 'separation-only';

export interface TetherConstraintParameters {
  readonly stiffness: number;
  readonly damping: number;
  readonly maximumForce: number;
  readonly velocityPolicy: TetherVelocityPolicy;
}

export interface TetherConstraintResult {
  readonly extension: number;
  readonly force: number;
}

/** Evaluate a pull-only cable spring while leaving scenario-specific tuning explicit. */
export function evaluateTetherConstraint(
  distance: number,
  cableLength: number,
  radialVelocity: number,
  parameters: TetherConstraintParameters
): TetherConstraintResult {
  const extension = Math.max(0, distance - cableLength);
  if (extension === 0) return { extension, force: 0 };

  const velocityForce =
    parameters.velocityPolicy === 'signed'
      ? -radialVelocity * parameters.damping
      : Math.max(0, radialVelocity) * parameters.damping;
  const force = Math.max(
    0,
    Math.min(parameters.maximumForce, extension * parameters.stiffness + velocityForce)
  );
  return { extension, force };
}
