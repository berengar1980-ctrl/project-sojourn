import { boundedSimulationStep, LOCAL_PHYSICS_STEP_SECONDS } from '../../core/simulation-step';
import type { PhysicalShipState } from '../../core/physical-ship-state';
import {
  stabilizeWorkTarget,
  type WorkTractorSetup,
} from '../local-space/work-target-stabilization';
import type { LocalAsteroid, LocalShipState } from '../../core/local-space-types';
import { DEPOT_SHIELD_MINOR_RATIO, isLogisticsDepotId } from '../../core/logistics-depot';
import { salvageSolidContactRadius } from '../../core/salvage-contact-profile';
import type {
  SalvageDebris,
  SalvageField,
  SalvageSection,
  SalvageWreck,
} from '../../core/salvage-types';
import type { ShipHardpoints } from '../../core/ship-types';
import { advanceFieldBodies } from '../local-space/field-body-runtime';
import { resolveLocalWreckContacts } from '../local-space/local-space-wreck-contacts';
import {
  createShieldWorldGeometry,
  type ShieldCollisionImpact,
} from '../local-space/local-space-collision';

type SalvageBody = SalvageDebris | SalvageSection | SalvageWreck;
interface FieldRoster {
  readonly wrecks: readonly SalvageWreck[];
  readonly dynamic: readonly boolean[];
  readonly debris: readonly SalvageDebris[];
  readonly sections: readonly SalvageSection[];
  readonly nativeAsteroids: readonly LocalAsteroid[];
}

interface WorldPhysics {
  readonly roster: FieldRoster;
  readonly owners: readonly SalvageBody[];
  readonly bodies: readonly LocalAsteroid[];
}
const physicsByField = new WeakMap<SalvageField, WorldPhysics>();

function isDynamicWreck(wreck: SalvageWreck): boolean {
  return Boolean(
    (wreck.containerVariant ||
      wreck.debrisVariant ||
      wreck.sectionVariant ||
      wreck.combatWreckVariant) &&
    wreck.driftVelocity &&
    wreck.rotation3d &&
    wreck.spin3d
  );
}

function ownersForField(field: SalvageField): SalvageBody[] {
  // Both selectable wrecks AND purely visual fragments are physical.
  // Click/scan eligibility and navigation planning are separate properties.
  const wreckIds = new Set(field.wrecks.map((wreck) => wreck.id));
  return [
    ...field.wrecks.filter(isDynamicWreck),
    ...(field.debris ?? []).filter((part) => !wreckIds.has(part.id)),
    ...(field.sections ?? []).filter((part) => !wreckIds.has(part.id)),
  ];
}

function toLocalAsteroid(owner: SalvageBody, isFieldSection: boolean): LocalAsteroid {
  const velocity = owner.driftVelocity ?? { x: 0, y: 0 };
  const angularVelocity = owner.spin3d?.z ?? 0;
  const isHeavy =
    isFieldSection ||
    ('sectionVariant' in owner && Boolean(owner.sectionVariant)) ||
    ('combatWreckVariant' in owner && Boolean(owner.combatWreckVariant));
  const kind = isHeavy
    ? 'section'
    : 'containerVariant' in owner && owner.containerVariant
      ? 'container'
      : 'debris';
  const depot = isLogisticsDepotId(owner.id);
  const physicalRadius = depot ? owner.radius : salvageSolidContactRadius(owner.radius, kind);
  const density = depot ? 100 : isHeavy ? 10 : owner.radius >= 28 ? 3.2 : 1.3;
  const mass = Math.max(1, Math.PI * owner.radius ** 2 * density);
  return {
    id: owner.id,
    kind: isHeavy ? 'resource' : 'debris',
    // Small floating debris may be hit, pushed and thrown but must NOT
    // trigger detours. Only large room-scale ship sections block routes.
    routeBlocking: isHeavy,
    position: { ...owner.position },
    radius: physicalRadius,
    ...(depot
      ? {
          contactEllipse: {
            radiusX: owner.radius,
            radiusY: owner.radius * DEPOT_SHIELD_MINOR_RATIO,
          },
          stationKeeping: { anchor: { ...owner.position }, heading: 0 },
        }
      : {}),
    rotation: owner.rotation3d?.z ?? ('rotation' in owner ? owner.rotation : 0),
    physics: {
      mass,
      centerOfMassOffset: { x: 0, y: 0 },
      velocity: { ...velocity },
      angularVelocity,
      momentOfInertia: Math.max(1, 0.5 * mass * owner.radius ** 2),
    },
    deposits: [],
    scanLevel: 'unscanned',
  };
}

function sameRoster<T>(saved: readonly T[], live: readonly T[] | undefined): boolean {
  if (saved.length !== (live?.length ?? 0)) return false;
  for (let index = 0; index < saved.length; index++) {
    if (saved[index] !== live?.[index]) return false;
  }
  return true;
}

function rosterMatches(roster: FieldRoster, field: SalvageField): boolean {
  if (
    !sameRoster(roster.wrecks, field.wrecks) ||
    !sameRoster(roster.debris, field.debris) ||
    !sameRoster(roster.sections, field.sections) ||
    !sameRoster(roster.nativeAsteroids, field.nativeAsteroids)
  )
    return false;
  // An existing wreck can become dynamic (or stationary) without being replaced.
  for (let index = 0; index < field.wrecks.length; index++) {
    if (roster.dynamic[index] !== isDynamicWreck(field.wrecks[index]!)) return false;
  }
  return true;
}

function getPhysics(field: SalvageField): WorldPhysics {
  const previous = physicsByField.get(field);
  // The hot path allocates nothing. Validate contents, not only array identity:
  // combat, recovery and save restoration can splice or replace individual owners.
  if (previous && rosterMatches(previous.roster, field)) return previous;

  const owners = ownersForField(field);
  const roster: FieldRoster = {
    wrecks: [...field.wrecks],
    dynamic: field.wrecks.map(isDynamicWreck),
    debris: [...(field.debris ?? [])],
    sections: [...(field.sections ?? [])],
    nativeAsteroids: [...(field.nativeAsteroids ?? [])],
  };
  const sectionIds = new Set((field.sections ?? []).map((section) => section.id));
  const unchangedOwners = previous && sameRoster(previous.owners, owners);
  const bodies =
    unchangedOwners && sameRoster(previous.roster.nativeAsteroids, field.nativeAsteroids)
      ? previous.bodies
      : [
          ...(unchangedOwners
            ? previous.bodies.slice(0, owners.length)
            : owners.map((owner) => toLocalAsteroid(owner, sectionIds.has(owner.id)))),
          ...roster.nativeAsteroids,
        ];
  const fresh: WorldPhysics = { roster, owners, bodies };
  physicsByField.set(field, fresh);
  return fresh;
}

function syncBodyPositions(world: WorldPhysics, dt: number): void {
  world.owners.forEach((owner, index) => {
    const body = world.bodies[index]!;
    owner.position = { ...body.position };
    owner.driftVelocity = { ...body.physics.velocity };
    if (owner.spin3d) Object.assign(owner.spin3d, { z: body.physics.angularVelocity });
    if (owner.rotation3d && owner.spin3d) {
      owner.rotation3d = {
        x: (owner.rotation3d.x + owner.spin3d.x * dt) % (Math.PI * 2),
        y: (owner.rotation3d.y + owner.spin3d.y * dt) % (Math.PI * 2),
        z: body.rotation,
      };
    }
    if ('rotation' in owner) owner.rotation = body.rotation;
  });
}

/** Coarse remote integration is allowed only for slow bodies. Fast or tiny
 * fragments retain the established physical substep to limit tunneling.
 */
function backgroundDriftSteps(bodies: readonly LocalAsteroid[], seconds: number): number {
  const fast = bodies.some(
    (body) =>
      Math.hypot(body.physics.velocity.x, body.physics.velocity.y) * seconds >
      Math.max(0.5, body.radius * 0.25)
  );
  return fast ? Math.ceil(seconds / LOCAL_PHYSICS_STEP_SECONDS) : 1;
}

/** Advance the same physical bodies and publish their actual pose. No deferred
 * time debt or parallel wreck state may survive a field handoff.
 */
export function advanceBackgroundSalvageDrift(field: SalvageField, deltaSeconds: number): void {
  const dt = boundedSimulationStep(deltaSeconds, 0.25);
  if (dt <= 0) return;
  const world = getPhysics(field);
  const steps = backgroundDriftSteps(world.bodies, dt);
  for (let step = 0; step < steps; step++) {
    advanceFieldBodies(world.bodies, dt / steps, field.width, field.height);
  }
  syncBodyPositions(world, dt);
}

/** Keep the asteroid engine authoritative instead of maintaining a second salvage solver. */
export function advanceSalvageContainerDrift(field: SalvageField, deltaSeconds: number): void {
  const dt = boundedSimulationStep(deltaSeconds, LOCAL_PHYSICS_STEP_SECONDS);
  if (dt <= 0) return;
  const world = getPhysics(field);
  advanceFieldBodies(world.bodies, dt, field.width, field.height);
  syncBodyPositions(world, dt);
}

/** The same impulse-based shield interaction that pushes asteroids away. */
export function resolveSalvageShieldContacts(
  field: SalvageField,
  ship: LocalShipState,
  hardpoints: ShipHardpoints,
  lengthMeters: number,
  shieldActive = true
): ShieldCollisionImpact[] {
  const world = getPhysics(field);
  const shield = createShieldWorldGeometry(hardpoints, lengthMeters);
  const collisions = resolveLocalWreckContacts(
    ship,
    ship.velocity,
    world.bodies,
    [],
    shield,
    lengthMeters,
    undefined,
    undefined,
    shieldActive
  );
  syncBodyPositions(world, 0);
  return collisions;
}

/** Route planner and tactical combat use live positions from the same cached bodies. */
export function salvageFieldPhysicsBodies(field: SalvageField): readonly LocalAsteroid[] {
  return getPhysics(field).bodies;
}

/** Publish contacts resolved by the patrol/traffic controllers on the cached bodies. */
export function syncSalvagePhysicsContacts(field: SalvageField): void {
  syncBodyPositions(getPhysics(field), 0);
}

/** Called after combat consumed a throwable fragment to avoid resurrecting it. */
export function invalidateSalvagePhysics(field: SalvageField): void {
  physicsByField.delete(field);
}

/** Both salvage controllers use the authoritative cached physical wreck body. */
export function stabilizeSalvageWorkTarget(
  field: SalvageField,
  ship: PhysicalShipState,
  targetId: string,
  tractor: WorkTractorSetup | undefined,
  seconds: number
): boolean {
  if (!tractor || tractor.range <= 0 || isLogisticsDepotId(targetId)) return false;
  const world = getPhysics(field);
  const target = world.bodies.find((body) => body.id === targetId);
  if (!target || !stabilizeWorkTarget(ship, target, tractor, seconds, world.bodies)) {
    return false;
  }
  // Publish only the affected owner's velocity; no second integration pass.
  const owner = world.owners.find((body) => body.id === targetId);
  if (owner) owner.driftVelocity = { ...target.physics.velocity };
  return true;
}
