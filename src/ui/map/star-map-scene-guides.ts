import type {
  StarMapLocationView,
  StarMapViewModel,
} from '../../features/star-map/star-map-view-model';
import type { MapCamera, ScreenPoint } from './map-camera';

export function drawPhysicalStar(
  context: CanvasRenderingContext2D,
  model: StarMapViewModel,
  point: ScreenPoint,
  radius: number,
  timeSeconds: number
): void {
  const shimmer = 0.92 + Math.sin(timeSeconds * 2.1 + 0.7) * 0.08;
  const corona = context.createRadialGradient(
    point.x,
    point.y,
    radius * 0.65,
    point.x,
    point.y,
    radius * 2.1
  );
  corona.addColorStop(0, 'rgba(255, 246, 206, ' + 0.5 * shimmer + ')');
  corona.addColorStop(0.28, 'rgba(255, 214, 117, ' + 0.3 * shimmer + ')');
  corona.addColorStop(0.62, 'rgba(244, 164, 64, ' + 0.13 * shimmer + ')');
  corona.addColorStop(1, 'rgba(240, 150, 56, 0)');
  context.fillStyle = corona;
  context.beginPath();
  context.arc(point.x, point.y, radius * 2.1, 0, Math.PI * 2);
  context.fill();

  const body = context.createRadialGradient(
    point.x - radius * 0.25,
    point.y - radius * 0.3,
    radius * 0.12,
    point.x,
    point.y,
    radius
  );
  body.addColorStop(0, '#ffffff');
  body.addColorStop(0.18, '#fffdf1');
  body.addColorStop(0.5, model.star.colorCore);
  body.addColorStop(0.82, model.star.colorCorona);
  body.addColorStop(1, '#c66a25');
  context.fillStyle = body;
  context.beginPath();
  context.arc(point.x, point.y, radius, 0, Math.PI * 2);
  context.fill();
}
export function drawOrbits(
  context: CanvasRenderingContext2D,
  model: StarMapViewModel,
  camera: MapCamera,
  width: number,
  height: number
): void {
  const star = camera.worldToScreen(model.star.position, width, height);
  const starOrbits = model.locations
    .filter((location) => location.kind === 'planet' && location.showOrbit)
    .map((location) => ({
      radius: location.orbitRadius,
      emphasized: location.isSelected || location.isCurrent,
    }))
    .filter((orbit): orbit is { radius: number; emphasized: boolean } => orbit.radius != null)
    .sort((a, b) => a.radius - b.radius);
  context.save();
  for (const [index, orbit] of starOrbits.entries()) {
    const major = camera.isPerspective?.() && index % 4 === 0;
    context.strokeStyle = orbit.emphasized
      ? camera.isPerspective?.()
        ? 'rgba(129, 151, 174, .24)'
        : 'rgba(129, 151, 174, .12)'
      : major
        ? 'rgba(129, 151, 174, .16)'
        : 'rgba(129, 151, 174, .026)';
    context.lineWidth = orbit.emphasized ? 1.2 : major ? 1 : 0.7;
    context.beginPath();
    camera.traceWorldCircle(context, star, orbit.radius, model.star.position, width, height);
    context.stroke();
  }

  if (camera.getRelativeZoom() >= 1.35) drawChildOrbits(context, model, camera, width, height);
  context.restore();
}
function drawChildOrbits(
  context: CanvasRenderingContext2D,
  model: StarMapViewModel,
  camera: MapCamera,
  width: number,
  height: number
): void {
  const drawn = new Set<string>();
  for (const location of model.locations) {
    if (!location.parentLocationId || location.orbitRadius == null) continue;
    const parent = model.locations.find((candidate) => candidate.id === location.parentLocationId);
    if (!parent) continue;
    const key = location.parentLocationId + ':' + location.orbitRadius;
    if (drawn.has(key)) continue;
    drawn.add(key);
    const center = camera.worldToScreen(parent.position, width, height);
    context.beginPath();
    camera.traceWorldCircle(context, center, location.orbitRadius, parent.position, width, height);
    context.stroke();
  }
}
export function drawRoute(
  context: CanvasRenderingContext2D,
  model: StarMapViewModel,
  camera: MapCamera,
  width: number,
  height: number,
  playerPoint: ScreenPoint
): void {
  const route = model.route;
  if (!route || route.points.length < 2) return;
  const routePoints = [...route.points];
  if (model.navigation.isTravelling) routePoints[0] = model.playerShip.position;

  context.save();
  context.strokeStyle = 'rgba(111, 190, 210, 0.72)';
  context.lineWidth = 1.4;
  context.setLineDash([6, 7]);
  context.beginPath();
  routePoints.forEach((point, index) => {
    const screen = index === 0 ? playerPoint : camera.worldToScreen(point, width, height);
    if (index === 0) context.moveTo(screen.x, screen.y);
    else context.lineTo(screen.x, screen.y);
  });
  context.stroke();
  context.restore();
}

export function drawLocationLabel(
  context: CanvasRenderingContext2D,
  displayMode: string,
  location: StarMapLocationView,
  x: number,
  y: number
): void {
  const font =
    displayMode === 'nav'
      ? '10px ui-monospace, monospace'
      : location.kind === 'planet'
        ? '11px system-ui'
        : '10px system-ui';
  context.save();
  context.font = font;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const width = context.measureText(location.name).width;
  const horizontalPadding = 6;
  const height = 17;
  context.fillStyle = displayMode === 'nav' ? 'rgba(3, 16, 12, .78)' : 'rgba(4, 11, 16, .78)';
  context.strokeStyle =
    location.isSelected || location.isCurrent
      ? 'rgba(140, 211, 229, .48)'
      : 'rgba(112, 139, 151, .24)';
  context.lineWidth = 1;
  context.beginPath();
  context.roundRect(
    x - width / 2 - horizontalPadding,
    y - height / 2,
    width + horizontalPadding * 2,
    height,
    3
  );
  context.fill();
  context.stroke();
  context.fillStyle = displayMode === 'nav' ? '#8fd7b1' : '#dfe8f3';
  context.fillText(location.name, x, y);
  context.restore();
}

export function starMapContentBounds(model: StarMapViewModel) {
  const points = [model.star.position, ...model.locations.map((location) => location.position)];
  const minX = Math.min(...points.map((point) => point.x));
  const maxX = Math.max(...points.map((point) => point.x));
  const minY = Math.min(...points.map((point) => point.y));
  const maxY = Math.max(...points.map((point) => point.y));
  const padding = 180;
  return {
    minX: minX - padding,
    minY: minY - padding,
    maxX: maxX + padding,
    maxY: maxY + padding,
  };
}
