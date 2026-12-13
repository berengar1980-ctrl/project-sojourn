import type { StarMapViewModel } from '../../features/star-map/star-map-view-model';
import { drawPirateInsignia } from '../ships/pirate-insignia-renderer';
import { ShipEngineEffectsRenderer } from '../ships/ship-engine-effects-renderer';
import { ShipManeuverEffectsRenderer } from '../ships/ship-maneuver-effects-renderer';
import type { ShipLightingCache } from '../ships/ship-lighting-cache';
import { ShipLightingRenderer } from '../ships/ship-lighting-renderer';
import { spriteDrawOffset, type ShipScreenGeometry } from '../ships/ship-hardpoint-projector';
import type { MapCamera, ScreenPoint } from './map-camera';
import {
  mapLocationVisualRadius,
  mapShipHullDepth,
  starMapShipCanvasWidth,
} from './map-visual-scale';
import { enqueueStellarPaint, type StellarDepthQueue } from './stellar-depth-queue';
import { OrbitalMapTransitions, projectOrbitalMapShip } from './orbital-map-projection';
import {
  layoutNpcMapLabels,
  type MapLabelBox,
  type NpcMapLabelRequest,
} from './npc-ship-label-layout';

export interface NpcShipMapHitArea {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

function shipImageAspect(image: HTMLImageElement | null, fallback: number): number {
  return image && image.complete && image.naturalWidth > 0 && image.naturalHeight > 0
    ? image.naturalWidth / image.naturalHeight
    : fallback;
}

function shipInViewport(
  point: ScreenPoint,
  widthPx: number,
  width: number,
  height: number
): boolean {
  const margin = Math.max(100, widthPx * 2);
  return (
    point.x >= -margin &&
    point.y >= -margin &&
    point.x <= width + margin &&
    point.y <= height + margin
  );
}

export class NpcShipMapRenderer {
  private readonly lighting = new ShipLightingRenderer();
  private readonly engines = new ShipEngineEffectsRenderer();
  private readonly maneuvers = new ShipManeuverEffectsRenderer();
  private readonly priorHeading = new Map<string, { angle: number; time: number }>();
  private readonly images = new Map<string, HTMLImageElement>();
  private readonly orbitalTransitions = new OrbitalMapTransitions();

  constructor(
    private readonly context: CanvasRenderingContext2D,
    private readonly requestRedraw: () => void
  ) {}

  destroy(): void {
    for (const image of this.images.values()) image.onload = null;
    this.images.clear();
    this.priorHeading.clear();
    this.orbitalTransitions.reset();
    this.lighting.destroy();
  }

  resetOrbitVisuals(): void {
    this.orbitalTransitions.reset();
  }

  draw(
    model: StarMapViewModel,
    camera: MapCamera,
    width: number,
    height: number,
    labelsVisible: boolean,
    navMode = false,
    orbitalAngles: ReadonlyMap<string, number> = new Map(),
    tilt = 0,
    lightingCache?: ShipLightingCache,
    queue?: StellarDepthQueue
  ): NpcShipMapHitArea[] {
    const hits: NpcShipMapHitArea[] = [];
    const zoom = camera.getRelativeZoom();
    const timeSeconds = performance.now() / 1000;
    const starPoint = camera.worldToScreen(model.star.position, width, height);
    const pendingLabels: NpcMapLabelRequest[] = [];

    for (const npc of model.npcShips) {
      const image = navMode ? null : this.image(npc.spriteUrl);
      const widthPx = starMapShipCanvasWidth(npc, zoom) * camera.perspectiveScale(npc.position);
      const location = model.locations.find((entry) => entry.id === npc.locationId);
      const stationary = !npc.isTravelling && !npc.combatMode;
      const point = projectOrbitalMapShip(
        npc.position,
        location,
        camera,
        width,
        height,
        widthPx,
        stationary,
        this.orbitalTransitions.blend(npc.id, stationary, timeSeconds * 1000),
        this.orbitalTransitions.angle(npc.id, orbitalAngles.get(npc.id))
      );
      const aspect = shipImageAspect(image, npc.spriteAspectRatio);
      const geometry: ShipScreenGeometry = {
        center: point,
        width: widthPx,
        height: widthPx / aspect,
        angle: camera.screenHeading(npc.headingRadians, npc.position),
        hullDepth: mapShipHullDepth(widthPx / aspect, tilt),
      };

      // Keep contact geometry and transitions even when an expensive sprite is off-screen.
      const visible = shipInViewport(point, widthPx, width, height);

      if (navMode) {
        const size = Math.min(12, Math.max(7, widthPx * 0.34));
        this.drawNavContact(point, geometry.angle, size);
        this.drawContactRing(model, npc.id, point.x, point.y, size * 2, size * 2);
      } else if (image && visible) {
        const paint = () => {
          this.drawShip(
            model,
            npc.id,
            image,
            geometry,
            starPoint,
            npc.headingRadians,
            npc.isTravelling,
            timeSeconds,
            lightingCache
          );
          if (npc.pirateMark) drawPirateInsignia(this.context, npc.pirateMark, geometry);
          this.drawContactRing(model, npc.id, point.x, point.y, widthPx, geometry.height);
        };
        enqueueStellarPaint(queue, npc.position, paint);
      }
      hits.push({
        id: npc.id,
        x: point.x,
        y: point.y,
        radius: navMode ? 19 : Math.max(20, Math.max(widthPx, geometry.height) * 0.85 + 8),
      });

      if (visible && (labelsVisible || npc.isInspectionTarget || npc.isBountyTarget)) {
        pendingLabels.push({
          id: npc.id,
          name:
            (npc.isInspectionTarget ? 'KONTROLLE · ' : npc.isBountyTarget ? 'KOPFGELD · ' : '') +
            npc.name,
          x: point.x,
          y: point.y,
          shipWidth: navMode ? 14 : widthPx,
          shipHeight: navMode ? 14 : geometry.height,
          isSelected: npc.isSelected === true,
          isPursuitTarget: npc.isPursuitTarget === true,
          isTravelling: npc.isTravelling,
        });
      }
    }

    const paintLabels = () => {
      this.drawNpcLabels(model, camera, width, height, zoom, navMode, pendingLabels);
    };
    enqueueStellarPaint(queue, null, paintLabels);
    return hits;
  }

  private drawNpcLabels(
    model: StarMapViewModel,
    camera: MapCamera,
    width: number,
    height: number,
    zoom: number,
    navMode: boolean,
    pendingLabels: readonly NpcMapLabelRequest[]
  ): void {
    if (pendingLabels.length === 0) return;
    const obstacles: MapLabelBox[] = [];
    for (const location of model.locations) {
      const point = camera.worldToScreen(location.position, width, height);
      const radius =
        mapLocationVisualRadius(location, zoom) * camera.perspectiveScale(location.position);
      obstacles.push({ x: point.x, y: point.y, width: radius * 2, height: radius * 2 });
      obstacles.push({
        x: point.x,
        y: point.y + radius + 17,
        width: Math.max(35, location.name.length * 6 + 12),
        height: 15,
      });
    }
    this.context.fillStyle = navMode ? '#8ed8ac' : 'rgba(196, 211, 221, .78)';
    this.context.font = '9px ui-monospace, monospace';
    this.context.textAlign = 'center';
    for (const label of layoutNpcMapLabels(pendingLabels, obstacles)) {
      this.context.fillText(label.name, label.x, label.baseline);
    }
  }

  private drawNavContact(
    point: { readonly x: number; readonly y: number },
    headingRadians: number,
    size: number
  ): void {
    const context = this.context;
    context.save();
    context.translate(point.x, point.y);
    context.rotate(headingRadians);
    context.strokeStyle = '#8bd9a9';
    context.fillStyle = 'rgba(93, 187, 126, .15)';
    context.lineWidth = 1.3;
    context.beginPath();
    context.moveTo(size, 0);
    context.lineTo(-size * 0.75, -size * 0.6);
    context.lineTo(-size * 0.38, 0);
    context.lineTo(-size * 0.75, size * 0.6);
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  }

  drawPursuitLine(
    model: StarMapViewModel,
    camera: MapCamera,
    width: number,
    height: number,
    playerPoint: { readonly x: number; readonly y: number },
    orbitalAngles: ReadonlyMap<string, number>
  ): void {
    const targetId = model.navigation.pursuitTargetId;
    if (!targetId) return;
    const target = model.npcShips.find((npc) => npc.id === targetId);
    if (!target) return;

    const from = playerPoint;
    const location = model.locations.find((entry) => entry.id === target.locationId);
    const stationary = !target.isTravelling && !target.combatMode;
    const targetWidth = starMapShipCanvasWidth(target, camera.getRelativeZoom());
    const to = projectOrbitalMapShip(
      target.position,
      location,
      camera,
      width,
      height,
      targetWidth * camera.perspectiveScale(target.position),
      stationary,
      this.orbitalTransitions.blend(target.id, stationary, performance.now()),
      this.orbitalTransitions.angle(target.id, orbitalAngles.get(target.id))
    );
    this.context.save();
    this.context.strokeStyle = target.isInspectionTarget ? '#80c8e8' : 'rgba(221, 82, 67, .58)';
    this.context.lineWidth = 1.3;
    this.context.setLineDash([4, 5]);
    this.context.beginPath();
    this.context.moveTo(from.x, from.y);
    this.context.lineTo(to.x, to.y);
    this.context.stroke();
    this.context.restore();
  }

  private image(spriteUrl: string): HTMLImageElement {
    const cached = this.images.get(spriteUrl);
    if (cached) return cached;
    const image = new Image();
    image.onload = this.requestRedraw;
    image.src = spriteUrl;
    this.images.set(spriteUrl, image);
    return image;
  }

  private drawShip(
    model: StarMapViewModel,
    npcId: string,
    image: HTMLImageElement,
    geometry: ShipScreenGeometry,
    starPoint: { readonly x: number; readonly y: number },
    headingRadians: number,
    isTravelling: boolean,
    timeSeconds: number,
    lightingCache?: ShipLightingCache
  ): void {
    const npc = model.npcShips.find((candidate) => candidate.id === npcId);
    if (!npc) return;
    const previous = this.priorHeading.get(npcId);
    const elapsed = previous ? timeSeconds - previous.time : 0;
    const delta = previous
      ? Math.atan2(
          Math.sin(headingRadians - previous.angle),
          Math.cos(headingRadians - previous.angle)
        )
      : 0;
    const turnRate =
      elapsed > 0.001 && elapsed < 0.5 ? Math.max(-1.15, Math.min(1.15, delta / elapsed)) : 0;
    this.priorHeading.set(npcId, { angle: headingRadians, time: timeSeconds });
    const demand = {
      turnRateRadiansPerSecond: turnRate,
      angularThrust: turnRate / 1.15,
      lateralThrust: 0,
      longitudinalThrust: 0,
    };
    const intensity = isTravelling ? 0.82 : 0;
    this.engines.drawExhaust(this.context, npc.hardpoints, geometry, intensity, timeSeconds);
    this.maneuvers.drawExhaust(this.context, npc.hardpoints, geometry, demand, timeSeconds);
    this.context.save();
    this.context.translate(geometry.center.x, geometry.center.y);
    this.context.rotate(geometry.angle);
    this.context.globalAlpha = isTravelling ? 0.96 : 0.8;
    if (image.complete && image.naturalWidth > 0) {
      const offset = spriteDrawOffset(npc.hardpoints, geometry);
      this.lighting.draw(this.context, {
        image,
        width: geometry.width,
        height: geometry.height,
        angle: geometry.angle,
        light: {
          x: starPoint.x - geometry.center.x,
          y: starPoint.y - geometry.center.y,
        },
        offsetX: offset.x,
        offsetY: offset.y,
        hullDepth: geometry.hullDepth ?? 0,
        cache: lightingCache,
      });
    } else {
      this.context.fillStyle =
        npc.job === 'pirate' ? '#c78f72' : npc.job === 'patrol' ? '#9fc8e8' : '#b5c4b1';
      this.context.fillRect(
        -geometry.width / 2,
        -geometry.height / 2,
        geometry.width,
        geometry.height
      );
    }
    this.context.restore();
    this.engines.drawGlow(this.context, npc.hardpoints, geometry, intensity, timeSeconds);
    this.maneuvers.drawGlow(this.context, npc.hardpoints, geometry, demand, timeSeconds);
  }

  private drawContactRing(
    model: StarMapViewModel,
    npcId: string,
    x: number,
    y: number,
    width: number,
    height: number
  ): void {
    const npc = model.npcShips.find((candidate) => candidate.id === npcId);
    // Ordinary NPC pursuits must not cover an entire busy port in orange circles.
    if (!npc || (!npc.isSelected && !npc.isPursuitTarget && !npc.isInspectionTarget)) return;

    this.context.save();
    this.context.strokeStyle = npc.isInspectionTarget
      ? '#80c8e8'
      : npc.isPursuitTarget
        ? 'rgba(233, 102, 83, .95)'
        : npc.combatMode
          ? 'rgba(225, 142, 75, .82)'
          : 'rgba(231, 193, 101, .84)';
    this.context.lineWidth = npc.isPursuitTarget ? 2.2 : 1.5;
    this.context.beginPath();
    this.context.arc(x, y, Math.max(width, height) * 0.72 + 5, 0, Math.PI * 2);
    this.context.stroke();
    this.context.restore();
  }
}
