import { FIELD_EXIT_RADIUS, seededLocalGate } from '../../core/local-space-exit';
import { isExpendableTractorPayload } from '../../core/tractor-payload';
import type { LocalAsteroid, LocalSpaceInstance } from '../../core/local-space-types';
import type { SalvageDebris, SalvageField } from '../../core/salvage-types';
import type { WorldPoint } from '../../core/world-types';
import { invalidateSalvagePhysics } from '../salvage/salvage-container-motion';

interface FieldBody {
  readonly id: string;
  position: WorldPoint;
  readonly radius: number;
  readonly collisionRadius?: number;
}

interface FieldGeometry {
  readonly width: number;
  readonly height: number;
  readonly seed: number;
}

// Derived templates are captured at generation, before saved poses or combat mutate them.
// They are not another field world or another persistence owner.
const miningTemplates = new WeakMap<LocalSpaceInstance, readonly LocalAsteroid[]>();
const salvageTemplates = new WeakMap<SalvageField, readonly SalvageDebris[]>();

function isExpendableAsteroid(rock: LocalAsteroid): boolean {
  return rock.deposits.length === 0 && isExpendableTractorPayload(rock);
}

export function rememberMiningDebrisTemplate(instance: LocalSpaceInstance): void {
  if (!miningTemplates.has(instance)) {
    miningTemplates.set(instance, structuredClone(instance.asteroids.filter(isExpendableAsteroid)));
  }
}

export function rememberSalvageDebrisTemplate(field: SalvageField): void {
  if (!salvageTemplates.has(field)) {
    salvageTemplates.set(
      field,
      structuredClone(
        (field.debris ?? []).filter((part) =>
          isExpendableTractorPayload({ kind: 'debris', radius: part.radius })
        )
      )
    );
  }
}

function bodyRadius(body: FieldBody): number {
  return Math.max(body.radius, body.collisionRadius ?? 0);
}

/** Restore at the original seeded position if clear, otherwise try bounded nearby positions. */
function clearPosition(
  body: FieldBody,
  field: FieldGeometry,
  occupied: readonly FieldBody[]
): WorldPoint | null {
  const radius = bodyRadius(body);
  const gate = seededLocalGate(field.width, field.height, field.seed);
  const clear = (point: WorldPoint) =>
    point.x >= radius &&
    point.y >= radius &&
    point.x <= field.width - radius &&
    point.y <= field.height - radius &&
    Math.hypot(point.x - gate.x, point.y - gate.y) >= FIELD_EXIT_RADIUS + radius + 40 &&
    occupied.every(
      (other) =>
        Math.hypot(point.x - other.position.x, point.y - other.position.y) >=
        radius + bodyRadius(other) + 6
    );
  if (clear(body.position)) return { ...body.position };
  const spacing = Math.max(50, radius * 2 + 12);
  for (let ring = 1; ring <= 8; ring++) {
    for (let step = 0; step < 12; step++) {
      const angle = (step * Math.PI) / 6;
      const point = {
        x: body.position.x + Math.cos(angle) * spacing * ring,
        y: body.position.y + Math.sin(angle) * spacing * ring,
      };
      if (clear(point)) return point;
    }
  }
  return null;
}

function replenish<T extends FieldBody>(
  field: FieldGeometry,
  live: T[],
  templates: readonly T[],
  blockers: readonly FieldBody[]
): number {
  const occupied: FieldBody[] = [...live, ...blockers];
  const known = new Set(occupied.map((body) => body.id));
  let count = 0;
  for (const template of templates) {
    if (known.has(template.id)) continue;
    const position = clearPosition(template, field, occupied);
    if (!position) continue;
    const restored = structuredClone(template);
    restored.position = position;
    live.push(restored);
    occupied.push(restored);
    known.add(restored.id);
    count++;
  }
  return count;
}

/** Only at a fresh visit outside of combat; retain all live poses, scans, ore and chunks. */
export function replenishMiningDebris(
  instance: LocalSpaceInstance,
  otherBodies: readonly FieldBody[] = []
): number {
  const templates = miningTemplates.get(instance);
  return templates ? replenish(instance, instance.asteroids, templates, otherBodies) : 0;
}

/** Only ambient scrap is replenished. The recoverable wreck collection is never modified. */
export function replenishSalvageDebris(field: SalvageField): number {
  const templates = salvageTemplates.get(field);
  if (!templates || !field.debris) return 0;
  const count = replenish(field, field.debris, templates, [
    ...field.wrecks,
    ...(field.sections ?? []),
    ...(field.nativeAsteroids ?? []),
  ]);
  if (count) invalidateSalvagePhysics(field);
  return count;
}
