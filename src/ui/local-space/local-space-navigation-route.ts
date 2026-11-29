import type { LocalSpaceViewModel } from '../../features/local-space/local-space-view-model';
import type { MapCamera } from '../map/map-camera';

export function drawLocalNavigationRoute(
  context: CanvasRenderingContext2D,
  camera: MapCamera,
  model: LocalSpaceViewModel,
  width: number,
  height: number
): void {
  // The cyan dotted line is a flight route, never a mining/tractor beam.
  // Once extraction starts, do not keep drawing the stale approach course.
  if (model.combat || model.miningPhase === 'extracting' || model.laserActive) return;
  const route = model.navigationRoute;
  const target = model.navigationTarget;
  if (!target || route.length === 0) return;

  const remainingRoute = remainingNavigationRoute(route, model.ship.position);
  if (remainingRoute.length === 0) return;
  drawNavigationRoutePoints(context, remainingRoute, target, (point) =>
    camera.worldToScreen(point, width, height)
  );
}

/** Clip the completed part of a route and show a short rejoin lead if needed. */
export function remainingNavigationRoute(
  route: readonly { readonly x: number; readonly y: number }[],
  position: { readonly x: number; readonly y: number }
): readonly { readonly x: number; readonly y: number }[] {
  if (route.length < 2) return route;
  let closestIndex = 0;
  let closestPoint = route[0]!;
  let closestDistanceSquared = Infinity;

  for (let index = 0; index < route.length - 1; index += 1) {
    const start = route[index]!;
    const end = route[index + 1]!;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lengthSquared = dx * dx + dy * dy;
    const fraction =
      lengthSquared > 0
        ? Math.max(
            0,
            Math.min(1, ((position.x - start.x) * dx + (position.y - start.y) * dy) / lengthSquared)
          )
        : 0;
    const point = { x: start.x + dx * fraction, y: start.y + dy * fraction };
    const distanceSquared = (position.x - point.x) ** 2 + (position.y - point.y) ** 2;
    if (distanceSquared < closestDistanceSquared) {
      closestIndex = index;
      closestPoint = point;
      closestDistanceSquared = distanceSquared;
    }
  }

  const rest = route.slice(closestIndex + 1);
  if (closestDistanceSquared <= 4) return [closestPoint, ...rest];
  return [position, closestPoint, ...rest];
}

/** Paint the same local-space route for campaign and FleetCombat camera projections. */
export function drawNavigationRoutePoints(
  context: CanvasRenderingContext2D,
  route: readonly { readonly x: number; readonly y: number }[],
  target: { readonly x: number; readonly y: number },
  project: (point: { readonly x: number; readonly y: number }) => { x: number; y: number }
): void {
  context.save();
  context.strokeStyle = 'rgba(104, 213, 239, .7)';
  context.lineWidth = 1.25;
  context.setLineDash([6, 6]);
  context.beginPath();
  drawRoundedRoute(context, route, project);
  context.stroke();
  context.setLineDash([]);

  const point = project(target);
  const pulse = 1 + Math.sin(performance.now() * 0.008) * 0.12;
  const radius = 8 * pulse;
  context.strokeStyle = 'rgba(119, 226, 248, .9)';
  context.lineWidth = 1.5;
  context.beginPath();
  context.arc(point.x, point.y, radius, 0, Math.PI * 2);
  context.stroke();
  context.beginPath();
  context.moveTo(point.x - radius - 5, point.y);
  context.lineTo(point.x + radius + 5, point.y);
  context.moveTo(point.x, point.y - radius - 5);
  context.lineTo(point.x, point.y + radius + 5);
  context.stroke();
  context.restore();
}

export function drawRoundedRoute(
  context: CanvasRenderingContext2D,
  route: readonly { readonly x: number; readonly y: number }[],
  project: (point: { readonly x: number; readonly y: number }) => { x: number; y: number }
): void {
  const first = project(route[0]!);
  context.moveTo(first.x, first.y);
  if (route.length < 3) {
    for (const point of route.slice(1)) {
      const screen = project(point);
      context.lineTo(screen.x, screen.y);
    }
    return;
  }

  for (let index = 1; index < route.length - 1; index += 1) {
    const previous = route[index - 1]!;
    const corner = route[index]!;
    const next = route[index + 1]!;
    const incomingLength = Math.hypot(previous.x - corner.x, previous.y - corner.y);
    const outgoingLength = Math.hypot(next.x - corner.x, next.y - corner.y);
    const incomingRatio = Math.min(0.38, 34 / Math.max(1, incomingLength));
    const outgoingRatio = Math.min(0.38, 34 / Math.max(1, outgoingLength));
    const entry = project({
      x: corner.x + (previous.x - corner.x) * incomingRatio,
      y: corner.y + (previous.y - corner.y) * incomingRatio,
    });
    const control = project(corner);
    const exit = project({
      x: corner.x + (next.x - corner.x) * outgoingRatio,
      y: corner.y + (next.y - corner.y) * outgoingRatio,
    });
    context.lineTo(entry.x, entry.y);
    context.quadraticCurveTo(control.x, control.y, exit.x, exit.y);
  }

  const last = project(route[route.length - 1]!);
  context.lineTo(last.x, last.y);
}
