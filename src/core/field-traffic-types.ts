import type { WorldPoint } from './world-types';

export interface FieldTrafficIntent {
  readonly priority: number;
  readonly movable: boolean;
  readonly waitingSeconds: number;
  readonly direction?: WorldPoint;
}

export interface FieldRouteObstacle {
  readonly id: string;
  readonly position: WorldPoint;
  readonly radius: number;
  readonly velocity?: WorldPoint;
  readonly intent?: FieldTrafficIntent;
}

/** Serializable state of the existing traffic recovery controller. */
export interface FieldTrafficProgress {
  id: string;
  priority: number;
  fixed: boolean;
  target?: WorldPoint;
  direction?: WorldPoint;
  waiting: number;
  sampleSeconds: number;
  sampleDistance: number;
  escapeBlockedSeconds: number;
  escape?: WorldPoint;
  bounds?: { readonly width: number; readonly height: number };
}

function finiteNonnegative(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function validPoint(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const point = value as Partial<WorldPoint>;
  return Number.isFinite(point.x) && Number.isFinite(point.y);
}

export function validFieldTrafficProgress(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const progress = value as Partial<FieldTrafficProgress>;
  return (
    typeof progress.id === 'string' &&
    typeof progress.fixed === 'boolean' &&
    [
      progress.priority,
      progress.waiting,
      progress.sampleSeconds,
      progress.sampleDistance,
      progress.escapeBlockedSeconds,
    ].every(finiteNonnegative) &&
    [progress.target, progress.direction, progress.escape].every(
      (point) => point === undefined || validPoint(point)
    ) &&
    (progress.bounds === undefined ||
      (finiteNonnegative(progress.bounds?.width) && finiteNonnegative(progress.bounds?.height)))
  );
}
