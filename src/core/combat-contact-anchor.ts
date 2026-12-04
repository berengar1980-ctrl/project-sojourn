interface Point {
  readonly x: number;
  readonly y: number;
}

export interface CombatContactPose {
  readonly position: Point;
  readonly headingRadians: number;
}

/** Store a visual contact in the ship's own axes at the actual hit instant. */
export function contactToLocal(point: Point, pose: CombatContactPose): Point {
  const x = point.x - pose.position.x;
  const y = point.y - pose.position.y;
  const c = Math.cos(pose.headingRadians);
  const s = Math.sin(pose.headingRadians);
  return { x: x * c + y * s, y: -x * s + y * c };
}

export function contactToWorld(local: Point, pose: CombatContactPose): Point {
  const c = Math.cos(pose.headingRadians);
  const s = Math.sin(pose.headingRadians);
  return {
    x: pose.position.x + local.x * c - local.y * s,
    y: pose.position.y + local.x * s + local.y * c,
  };
}

/** A miss, obstacle hit or legacy event without an anchor stays in world space. */
export function impactContact(
  impact: { readonly layer: string; readonly position: Point; readonly targetLocal?: Point },
  pose?: CombatContactPose
): Point {
  return pose && impact.targetLocal && (impact.layer === 'shield' || impact.layer === 'hull')
    ? contactToWorld(impact.targetLocal, pose)
    : impact.position;
}
