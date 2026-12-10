import type { WorldPoint } from './world-types';

export function rotatePoint(point: WorldPoint, angle: number): { x: number; y: number } {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  return {
    x: point.x * cosine - point.y * sine,
    y: point.x * sine + point.y * cosine,
  };
}

export function distance(a: WorldPoint, b: WorldPoint): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function squaredDistance(a: WorldPoint, b: WorldPoint): number {
  const x = a.x - b.x;
  const y = a.y - b.y;
  return x * x + y * y;
}

/** Caller supplies its existing short-segment denominator policy. */
export function clampedSegmentProjection(
  point: WorldPoint,
  start: WorldPoint,
  dx: number,
  dy: number,
  lengthSquared: number
): number {
  if (lengthSquared <= 0) return 0;
  return Math.max(
    0,
    Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared)
  );
}

export function pointToSegmentDistanceSquared(
  point: WorldPoint,
  start: WorldPoint,
  end: WorldPoint
): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return squaredDistance(point, start);

  const projection = clampedSegmentProjection(point, start, dx, dy, lengthSquared);
  const offsetX = point.x - (start.x + projection * dx);
  const offsetY = point.y - (start.y + projection * dy);
  return offsetX * offsetX + offsetY * offsetY;
}

/** Closest-approach warning for the existing constant-relative-velocity model. */
export function predictsClosingContact(
  dx: number,
  dy: number,
  vx: number,
  vy: number,
  warningRange: number,
  horizon: number
): boolean {
  if (Math.hypot(dx, dy) <= warningRange) return dx * vx + dy * vy < 0;
  const relativeSpeedSquared = vx * vx + vy * vy;
  if (relativeSpeedSquared < 0.001) return false;
  const time = Math.max(0, Math.min(horizon, -(dx * vx + dy * vy) / relativeSpeedSquared));
  if (time <= 0 || time >= horizon) return false;
  return Math.hypot(dx + vx * time, dy + vy * time) < warningRange;
}

/** Common contact axis; coincident centers use the existing positive-x normal. */
export function contactAxis(
  dx: number,
  dy: number
): {
  readonly distance: number;
  readonly normal: WorldPoint;
} {
  const length = Math.hypot(dx, dy);
  const normal = length > 0.001 ? { x: dx / length, y: dy / length } : { x: 1, y: 0 };
  return { distance: length, normal };
}

/** Conservative circular broadphase; callers retain their own margin and narrow phase. */
export function contactCandidate(dx: number, dy: number, reach: number): boolean {
  return !(dx * dx + dy * dy > reach * reach);
}

interface CircleCandidate {
  readonly position: WorldPoint;
  readonly radius: number;
}

/** Index immutable obstacle centers for one solver call, preserving original order.
 * Requery after any positional correction; never cache moving ship candidates.
 */
export function circleCandidateQuery(
  obstacles: readonly CircleCandidate[]
): (center: WorldPoint, radius: number, from: number) => readonly number[] {
  const all = obstacles.map((_, index) => index);
  const cell = 256;
  if (obstacles.length < 32) return (_center, _radius, from) => all.slice(from);
  const bins = new Map<number, number[]>();
  let maximumRadius = 0;
  for (const [index, obstacle] of obstacles.entries()) {
    if (!Number.isFinite(obstacle.position.x) || !Number.isFinite(obstacle.radius))
      return (_center, _radius, from) => all.slice(from);
    maximumRadius = Math.max(maximumRadius, obstacle.radius);
    const key = Math.floor(obstacle.position.x / cell);
    const bucket = bins.get(key) ?? [];
    bucket.push(index);
    bins.set(key, bucket);
  }
  return (center, radius, from) => {
    const reach = radius + maximumRadius;
    const low = Math.floor((center.x - reach) / cell);
    const high = Math.floor((center.x + reach) / cell);
    if (!Number.isFinite(low) || !Number.isFinite(high) || high - low > bins.size)
      return all.slice(from);
    const candidates: number[] = [];
    for (let key = low; key <= high; key++) {
      for (const index of bins.get(key) ?? []) {
        if (index >= from) candidates.push(index);
      }
    }
    return candidates.sort((a, b) => a - b);
  };
}

/** Continuous route progress: accept a fly-through, not only a point hit. */
export function routeWaypointPassed(
  position: WorldPoint,
  waypoint: WorldPoint,
  previous: WorldPoint | undefined,
  captureRadius: number
): boolean {
  if (distance(position, waypoint) <= captureRadius) return true;
  if (!previous) return false;
  const legX = waypoint.x - previous.x;
  const legY = waypoint.y - previous.y;
  const legLength = Math.hypot(legX, legY);
  if (legLength <= 0) return true;
  const fromStartX = position.x - previous.x;
  const fromStartY = position.y - previous.y;
  const along = (fromStartX * legX + fromStartY * legY) / legLength;
  const crossTrack = Math.abs(fromStartX * legY - fromStartY * legX) / legLength;
  return along >= legLength && crossTrack <= captureRadius * 2;
}

export function routeWaypointCaptureRadius(cruiseSpeed: number): number {
  return Math.max(18, Math.min(48, cruiseSpeed * 0.32));
}

/** Keep a route committed until its world-space goal has materially moved. */
export function routeGoalMoved(previous: WorldPoint | undefined, target: WorldPoint): boolean {
  return previous === undefined || distance(previous, target) > 12;
}

/** A leg may leave an existing clearance overlap, but never dive farther into it. */
export function circleRouteLegClear(
  start: WorldPoint,
  end: WorldPoint,
  center: WorldPoint,
  radius: number
): boolean {
  const initial = squaredDistance(start, center);
  if (initial < radius * radius) {
    return (
      (start.x - center.x) * (end.x - start.x) + (start.y - center.y) * (end.y - start.y) >= 0 &&
      squaredDistance(end, center) > initial
    );
  }
  return pointToSegmentDistanceSquared(center, start, end) >= radius * radius;
}

/** A route leg must clear the actual body and its forecast position. */
export function fieldRouteLegClear(
  start: WorldPoint,
  end: WorldPoint,
  obstacle: {
    readonly position: WorldPoint;
    readonly radius: number;
    readonly velocity?: WorldPoint;
  },
  clearance: number,
  predictionSeconds = 0
): boolean {
  const radius = obstacle.radius + clearance;
  if (!circleRouteLegClear(start, end, obstacle.position, radius)) return false;
  const velocity = obstacle.velocity;
  if (!velocity || predictionSeconds <= 0) return true;
  return circleRouteLegClear(
    start,
    end,
    {
      x: obstacle.position.x + velocity.x * predictionSeconds,
      y: obstacle.position.y + velocity.y * predictionSeconds,
    },
    radius
  );
}

/** Shared braking horizon for a moving route obstacle. */
export function routePredictionSeconds(speed: number, acceleration: number): number {
  return Math.max(0.4, Math.min(3, speed / Math.max(1, acceleration)));
}

/** Use the live velocity magnitude for capture, including reverse and lateral drift. */
export function routePhysicalSpeed(pose: {
  readonly speed: number;
  readonly velocity?: WorldPoint;
}): number {
  return pose.velocity ? Math.hypot(pose.velocity.x, pose.velocity.y) : Math.abs(pose.speed);
}

/** A discontinuous corner needs a low crossing speed; rounded samples do not. */
export const ROUTE_STOP_CORNER_ANGLE = 1.05;
export const ROUTE_ACCELERATION_MARGIN = 0.4;

function routeHeading(from: WorldPoint, to: WorldPoint): number {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

function headingDifference(a: number, b: number): number {
  return Math.acos(Math.max(-1, Math.min(1, Math.cos(b - a))));
}

export function routeCornerAngle(route: readonly WorldPoint[], index: number): number {
  const previous = route[index - 1];
  const corner = route[index];
  const next = route[index + 1];
  if (!previous || !corner || !next) return 0;
  if (distance(previous, corner) < 0.01 || distance(corner, next) < 0.01) return 0;
  return headingDifference(routeHeading(previous, corner), routeHeading(corner, next));
}

export function routeCornerRequiresStop(route: readonly WorldPoint[], index: number): boolean {
  return routeCornerAngle(route, index) >= ROUTE_STOP_CORNER_ANGLE;
}

function cornerSpeedLimit(
  route: readonly WorldPoint[],
  index: number,
  acceleration: number,
  turnRate: number,
  minimumCornerSpeed: number
): number {
  const angle = routeCornerAngle(route, index);
  if (angle >= ROUTE_STOP_CORNER_ANGLE) return minimumCornerSpeed;
  if (angle < 0.025) return Infinity;
  const corner = route[index]!;
  const length = Math.min(distance(route[index - 1]!, corner), distance(corner, route[index + 1]!));
  const radius = length / (2 * Math.sin(angle / 2));
  return Math.min(Math.sqrt(acceleration * radius), turnRate * radius) * 0.75;
}

export interface RouteSpeedProfile {
  readonly cruiseSpeed: number;
  readonly acceleration: number;
  readonly turnRate: number;
  readonly brakeAtEnd: boolean;
  /** Tactical fly-through can retain a small speed instead of stopping in enemy fire. */
  readonly minimumCornerSpeed?: number;
}

/** One distance-based speed envelope for civilian and tactical detours. */
export function routePlannedSpeed(
  position: WorldPoint,
  route: readonly WorldPoint[],
  index: number,
  profile: RouteSpeedProfile
): number {
  const acceleration = Math.max(0.01, profile.acceleration * ROUTE_ACCELERATION_MARGIN);
  const cruise = profile.cruiseSpeed;
  let range = distance(position, route[index]!);
  let speed = cruise;
  for (let cursor = index; cursor < route.length; cursor += 1) {
    const final = cursor === route.length - 1;
    const cornerSpeed =
      final && profile.brakeAtEnd
        ? 0
        : cornerSpeedLimit(
            route,
            cursor,
            acceleration,
            profile.turnRate,
            profile.minimumCornerSpeed ?? 0
          );
    speed = Math.min(speed, Math.sqrt(cornerSpeed ** 2 + 2 * acceleration * range));
    if (range > cruise ** 2 / (2 * acceleration)) break;
    if (!final) range += distance(route[cursor]!, route[cursor + 1]!);
  }
  return speed;
}

export function routeLateralSpeed(cruiseSpeed: number): number {
  return Math.min(32, cruiseSpeed * 0.32);
}

export function restToRestSeconds(length: number, speed: number, acceleration: number): number {
  const cap = Math.max(0.01, speed);
  const a = Math.max(0.01, acceleration);
  const rampDistance = cap ** 2 / a;
  return length <= rampDistance
    ? 2 * Math.sqrt(length / a)
    : (2 * cap) / a + (length - rampDistance) / cap;
}

interface LateralRoutePose {
  readonly headingRadians: number;
  readonly velocity: WorldPoint;
}

/** Keep the bow only for a compact offset that restores the original course.
 * Compare full-leg travel and two yaw costs, not the shrinking remaining range.
 */
export function routeShouldStrafe(
  pose: LateralRoutePose,
  route: readonly WorldPoint[],
  index: number,
  profile: RouteSpeedProfile
): boolean {
  const previous = route[index - 1];
  const target = route[index];
  const next = route[index + 1];
  if (!previous || !target || !next || !Number.isFinite(pose.headingRadians)) return false;
  // Tactical checkpoints retain the origin of the current leg, not the
  // completed inbound leg. Its heading is represented by the real bow.
  if (index > 1 && !routeCornerRequiresStop(route, index - 1)) return false;
  if (!routeCornerRequiresStop(route, index)) return false;
  const leg = routeHeading(previous, target);
  const onward = routeHeading(target, next);
  const turnIn = headingDifference(pose.headingRadians, leg);
  const turnOut = headingDifference(leg, onward);
  if (Math.abs(turnIn - Math.PI / 2) > 0.45) return false;
  if (headingDifference(pose.headingRadians, onward) > 0.3) return false;
  const crossVelocity = Math.cos(leg) * pose.velocity.y - Math.sin(leg) * pose.velocity.x;
  if (Math.abs(crossVelocity) > 3) return false;
  const length = distance(previous, target);
  const lateral = restToRestSeconds(
    length,
    routeLateralSpeed(profile.cruiseSpeed),
    profile.acceleration * ROUTE_ACCELERATION_MARGIN
  );
  const forward =
    restToRestSeconds(length, profile.cruiseSpeed, profile.acceleration) +
    (turnIn + turnOut) / Math.max(0.01, profile.turnRate);
  // A safe compact offset is eligible even when its estimated duration ties turning.
  return lateral <= forward;
}

/** Estimate time to a point on a leg using signed current velocity and acceleration.
 * Negative entry speed accounts for momentum in the opposite direction.
 */
export function routeLegTravelSeconds(
  length: number,
  initialSpeed: number,
  cruiseSpeed: number,
  acceleration: number
): number {
  if (length <= 0) return 0;
  const cap = Math.max(1, cruiseSpeed);
  const a = Math.max(0.01, acceleration);
  const initial = Math.max(-cap, Math.min(cap, initialSpeed));
  const rampSeconds = (cap - initial) / a;
  const rampDistance = ((initial + cap) / 2) * rampSeconds;
  if (length <= rampDistance) return (Math.sqrt(initial ** 2 + 2 * a * length) - initial) / a;
  return rampSeconds + (length - rampDistance) / cap;
}

/** Serializable inputs to route planning; no new flight state or integrator. */
export interface RouteEntryMotion {
  readonly velocity: WorldPoint;
  readonly headingRadians: number;
  readonly acceleration: number;
  readonly turnRate: number;
  readonly cruiseSpeed?: number;
}

/** Limit entry speed only when significant live momentum opposes the new leg. */
export function routeEntrySpeedLimit(
  start: WorldPoint,
  waypoint: WorldPoint,
  motion: RouteEntryMotion,
  cruiseSpeed: number
): number {
  const speed = Math.hypot(motion.velocity.x, motion.velocity.y);
  const range = distance(start, waypoint);
  if (speed < 12 || range < 1) return cruiseSpeed;
  const direction = routeHeading(start, waypoint);
  const drift = Math.atan2(motion.velocity.y, motion.velocity.x);
  const mismatch = headingDifference(drift, direction);
  if (mismatch < 0.9) return cruiseSpeed;
  const turnSeconds =
    headingDifference(motion.headingRadians, direction) / Math.max(0.1, motion.turnRate);
  const brakingSpeed = Math.sqrt(2 * Math.max(1, motion.acceleration) * range);
  const turnSpeed = range / Math.max(1, turnSeconds);
  const alignment = Math.max(0, Math.min(1, (2.2 - mismatch) / 1.3));
  const entrySpeed = 8 + Math.max(0, cruiseSpeed - 8) * alignment;
  return Math.min(cruiseSpeed, entrySpeed, brakingSpeed, turnSpeed);
}

/** Candidate endpoint of a real, acceleration-limited braking maneuver. */
export function routeEntryBrakingPoint(
  start: WorldPoint,
  waypoint: WorldPoint,
  motion: RouteEntryMotion
): WorldPoint | undefined {
  const speed = Math.hypot(motion.velocity.x, motion.velocity.y);
  if (speed < 20 || distance(start, waypoint) < 1) return undefined;
  const drift = Math.atan2(motion.velocity.y, motion.velocity.x);
  if (headingDifference(drift, routeHeading(start, waypoint)) < 1.65) return undefined;
  const seconds = speed / Math.max(1, motion.acceleration);
  return {
    x: start.x + motion.velocity.x * seconds * 0.5,
    y: start.y + motion.velocity.y * seconds * 0.5,
  };
}

/** A bounded retry policy; collision handling remains the physical world's job. */
export function routeRecoverySpeedFactor(waitingSeconds: number): number {
  return waitingSeconds >= 8 ? 0.35 : 0;
}

export function routeMotionInputs(
  pose: { velocity: WorldPoint; headingRadians: number },
  acceleration: number,
  turnRate: number,
  cruiseSpeed?: number
): { entryMotion: RouteEntryMotion; predictionSeconds: number } {
  const speed = Math.hypot(pose.velocity.x, pose.velocity.y);
  return {
    entryMotion: {
      velocity: { ...pose.velocity },
      headingRadians: pose.headingRadians,
      acceleration,
      turnRate,
      ...(cruiseSpeed === undefined ? {} : { cruiseSpeed }),
    },
    predictionSeconds: routePredictionSeconds(speed, acceleration),
  };
}

function legManeuverSeconds(
  length: number,
  entry: number,
  exit: number,
  profile: RouteSpeedProfile
): number {
  const a = Math.max(0.01, profile.acceleration);
  const b = a * ROUTE_ACCELERATION_MARGIN;
  const peak = Math.min(
    profile.cruiseSpeed,
    Math.sqrt((2 * length + entry ** 2 / a + exit ** 2 / b) / (1 / a + 1 / b))
  );
  const up = Math.max(0, peak - entry) / a;
  const down = Math.max(0, peak - exit) / b;
  const ramp = ((peak + entry) * up + (peak + exit) * down) / 2;
  return up + down + Math.max(0, length - ramp) / Math.max(1, peak);
}

/** Estimate travel time with the same speed envelope, including acceleration and corner braking. */
export function routeManeuverSeconds(
  route: readonly WorldPoint[],
  motion: RouteEntryMotion,
  profile: RouteSpeedProfile
): number {
  let total = 0;
  let heading = motion.headingRadians;
  let velocity = motion.velocity;
  for (let index = 1; index < route.length; index += 1) {
    const start = route[index - 1]!;
    const end = route[index]!;
    const legHeading = routeHeading(start, end);
    const length = distance(start, end);
    if (routeShouldStrafe({ headingRadians: heading, velocity }, route, index, profile)) {
      total += restToRestSeconds(
        length,
        routeLateralSpeed(profile.cruiseSpeed),
        profile.acceleration * ROUTE_ACCELERATION_MARGIN
      );
      velocity = { x: 0, y: 0 };
      continue;
    }
    const turn = headingDifference(heading, legHeading) / Math.max(0.1, profile.turnRate);
    const along = velocity.x * Math.cos(legHeading) + velocity.y * Math.sin(legHeading);
    const entry = Math.max(0, Math.min(along, routePlannedSpeed(start, route, index, profile)));
    const exit = Math.min(
      routePlannedSpeed(end, route, index, profile),
      Math.sqrt(entry ** 2 + 2 * profile.acceleration * length)
    );
    const travel = legManeuverSeconds(length, entry, exit, profile);
    total += Math.max(turn, travel) + Math.min(turn, travel) * 0.25;
    velocity = { x: Math.cos(legHeading) * exit, y: Math.sin(legHeading) * exit };
    heading = legHeading;
  }
  return total;
}
