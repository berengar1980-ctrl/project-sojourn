import type { WorldPoint } from '../../core/world-types';
import {
  projectSpaceOffset,
  unprojectSpacePlane,
  type SpaceViewOrientation,
} from '../space/space-view-projection';

import {
  projectStellarPlane,
  stellarPerspectiveFactor,
  unprojectStellarPlane,
} from './stellar-perspective';

export const STANDARD_MAP_MAX_ZOOM = 4.6;
export const STELLAR_MAP_MAX_ZOOM = 24;
export const STELLAR_MAP_MAX_TILT = Math.PI / 3;
const MIN_RELATIVE_ZOOM = 1;

export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

export interface MapBounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

export class MapCamera {
  private x = 0;
  private y = 0;
  private zoom = 1;
  private minimumZoom = 0.25;
  private maximumZoom = 4;
  private fitZoom = 1;
  private relativeZoomLimit = STANDARD_MAP_MAX_ZOOM;
  private perspective = false;
  private yaw = 0;
  private tilt = 0;

  constructor(
    private readonly worldWidth: number,
    private readonly worldHeight: number
  ) {}

  fit(viewWidth: number, viewHeight: number, bounds?: MapBounds): void {
    const fitZoom = this.calculateFitZoom(viewWidth, viewHeight, bounds);
    const { minX, minY, maxX, maxY } = this.resolveBounds(bounds);

    this.applyZoomLimits(fitZoom, 1);
    this.x = (minX + maxX) / 2;
    this.y = (minY + maxY) / 2;
  }

  updateViewport(viewWidth: number, viewHeight: number, bounds?: MapBounds): void {
    const relativeZoom = Math.min(
      this.relativeZoomLimit,
      Math.max(MIN_RELATIVE_ZOOM, this.getRelativeZoom())
    );
    this.applyZoomLimits(this.calculateFitZoom(viewWidth, viewHeight, bounds), relativeZoom);
  }

  private resolveBounds(bounds?: MapBounds): MapBounds {
    return {
      minX: bounds?.minX ?? 0,
      minY: bounds?.minY ?? 0,
      maxX: bounds?.maxX ?? this.worldWidth,
      maxY: bounds?.maxY ?? this.worldHeight,
    };
  }

  private calculateFitZoom(viewWidth: number, viewHeight: number, bounds?: MapBounds): number {
    const padding = 72;
    const { minX, minY, maxX, maxY } = this.resolveBounds(bounds);
    const contentWidth = Math.max(1, maxX - minX);
    const contentHeight = Math.max(1, maxY - minY);
    const fitZoom = Math.min(
      Math.max(1, viewWidth - padding) / contentWidth,
      Math.max(1, viewHeight - padding) / contentHeight
    );
    return Math.max(0.12, fitZoom);
  }

  private applyZoomLimits(fitZoom: number, relativeZoom: number): void {
    this.fitZoom = fitZoom;
    this.minimumZoom = fitZoom * MIN_RELATIVE_ZOOM;
    this.maximumZoom = fitZoom * this.relativeZoomLimit;
    this.zoom = Math.min(this.maximumZoom, Math.max(this.minimumZoom, fitZoom * relativeZoom));
  }

  setCloseZoomEnabled(enabled: boolean): void {
    this.relativeZoomLimit = enabled ? STELLAR_MAP_MAX_ZOOM : STANDARD_MAP_MAX_ZOOM;
    this.applyZoomLimits(this.fitZoom, this.getRelativeZoom());
  }

  setPerspectiveEnabled(enabled: boolean): void {
    this.perspective = enabled;
  }

  isPerspective(): boolean {
    return this.perspective;
  }

  private perspectiveDistance(): number {
    return Math.max(1, Math.hypot(this.worldWidth, this.worldHeight) * 0.85);
  }

  depthAt(point: WorldPoint): number {
    if (!this.perspective) return 0;
    return projectSpaceOffset(point.x - this.x, point.y - this.y, 0, this.getOrientation()).depth;
  }

  perspectiveScale(point: WorldPoint): number {
    return this.perspective
      ? stellarPerspectiveFactor(this.depthAt(point), this.perspectiveDistance())
      : 1;
  }

  focus(point: WorldPoint): void {
    this.x = point.x;
    this.y = point.y;
    this.zoom = this.maximumZoom;
  }

  pan(screenDx: number, screenDy: number): void {
    const offset = this.inverseOffset(screenDx, screenDy);
    this.x -= offset.x;
    this.y -= offset.y;
  }

  zoomAt(factor: number, screen: ScreenPoint, viewWidth: number, viewHeight: number): void {
    const before = this.screenToWorld(screen, viewWidth, viewHeight);
    this.zoom = Math.min(this.maximumZoom, Math.max(this.minimumZoom, this.zoom * factor));
    const after = this.screenToWorld(screen, viewWidth, viewHeight);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
  }

  worldToScreen(point: WorldPoint, viewWidth: number, viewHeight: number): ScreenPoint {
    const dx = point.x - this.x;
    const dy = point.y - this.y;
    const orientation = this.getOrientation();
    if (this.perspective) {
      const offset = projectStellarPlane(dx, dy, orientation, this.perspectiveDistance());
      return { x: offset.x * this.zoom + viewWidth / 2, y: offset.y * this.zoom + viewHeight / 2 };
    }
    const offset = projectSpaceOffset(dx * this.zoom, dy * this.zoom, 0, orientation);
    return { x: offset.x + viewWidth / 2, y: offset.y + viewHeight / 2 };
  }

  screenToWorld(point: ScreenPoint, viewWidth: number, viewHeight: number): WorldPoint {
    const offset = this.inverseOffset(point.x - viewWidth / 2, point.y - viewHeight / 2);
    return { x: offset.x + this.x, y: offset.y + this.y };
  }

  private inverseOffset(x: number, y: number): WorldPoint {
    const orientation = this.getOrientation();
    return this.perspective
      ? unprojectStellarPlane(x / this.zoom, y / this.zoom, orientation, this.perspectiveDistance())
      : unprojectSpacePlane(x / this.zoom, y / this.zoom, orientation);
  }

  setOrientation(yaw: number, tilt: number): void {
    this.yaw = yaw;
    this.tilt = Math.min(STELLAR_MAP_MAX_TILT, Math.max(0, tilt));
  }

  getOrientation(): SpaceViewOrientation {
    return { yaw: this.yaw, tilt: this.tilt };
  }

  screenHeading(heading: number, position?: WorldPoint): number {
    if (this.perspective && position) {
      const a = this.worldToScreen(position, 0, 0);
      const b = this.worldToScreen(
        { x: position.x + Math.cos(heading), y: position.y + Math.sin(heading) },
        0,
        0
      );
      return Math.atan2(b.y - a.y, b.x - a.x);
    }
    if (this.yaw === 0 && this.tilt === 0) return heading;
    const direction = projectSpaceOffset(
      Math.cos(heading),
      Math.sin(heading),
      0,
      this.getOrientation()
    );
    return Math.atan2(direction.y, direction.x);
  }

  traceWorldCircle(
    context: CanvasRenderingContext2D,
    center: ScreenPoint,
    radius: number,
    worldCenter?: WorldPoint,
    width = 0,
    height = 0
  ): void {
    if (this.perspective && worldCenter) {
      for (let index = 0; index <= 72; index += 1) {
        const angle = (index * Math.PI * 2) / 72;
        const point = this.worldToScreen(
          {
            x: worldCenter.x + Math.cos(angle) * radius,
            y: worldCenter.y + Math.sin(angle) * radius,
          },
          width,
          height
        );
        if (index === 0) context.moveTo(point.x, point.y);
        else context.lineTo(point.x, point.y);
      }
      context.closePath();
      return;
    }
    const screenRadius = this.scale(radius);
    if (this.tilt === 0) {
      context.arc(center.x, center.y, screenRadius, 0, Math.PI * 2);
      return;
    }
    context.ellipse(
      center.x,
      center.y,
      screenRadius,
      screenRadius * Math.cos(this.tilt),
      0,
      0,
      Math.PI * 2
    );
  }

  scale(value: number): number {
    return value * this.zoom;
  }

  getZoom(): number {
    return this.zoom;
  }

  getRelativeZoom(): number {
    return this.zoom / this.fitZoom;
  }

  getCenter(): WorldPoint {
    return { x: this.x, y: this.y };
  }
}
