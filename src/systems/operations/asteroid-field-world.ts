import { fieldSimulationLod, withFieldSimulationLod } from '../navigation/field-simulation-lod';
import { measurePerformance } from '../../core/performance-diagnostics';
import { isCombatWreckVariant } from '../../core/combat-wreck-variant';
import type { LocalAsteroid, LocalSpaceInstance, MiningChunk } from '../../core/local-space-types';
import type { SalvageField, SalvageWreck } from '../../core/salvage-types';
import {
  advanceSalvageContainerDrift,
  invalidateSalvagePhysics,
  salvageFieldPhysicsBodies,
  syncSalvagePhysicsContacts,
} from '../salvage/salvage-container-motion';
import type { SectorNpcState } from '../../core/npc-types';
import type { LocalMinerCheckpoint } from '../npcs/npc-mining-targets';
import { cloneCareerJson } from '../persistence/career-save-contract';
import type { LocalPirateCheckpoint } from '../npcs/npc-local-pirate-checkpoint';
import type { SecurityDroneCheckpoint } from './asteroid-security-drone-checkpoint';
import type { WorldLocation, WorldPoint } from '../../core/world-types';
import { generateMiningSpace } from '../local-space/local-space-generator';
import { rememberMiningDebrisTemplate, replenishMiningDebris } from './field-debris-replenishment';
import type { NpcLocalMiningService } from '../npcs/npc-mining-targets';
import { LocalPirateTraffic } from '../npcs/npc-local-pirate-service';
import { hashId } from '../npcs/npc-mining-targets';
import { AsteroidSecurityDrone } from './asteroid-security-drone';
import type { AsteroidClaimRegistry } from './asteroid-claim-registry';

const COMBAT_WRECK_LIFETIME_SECONDS = 600;

export interface AsteroidFieldRuntime {
  readonly locationId: string;
  readonly instance: LocalSpaceInstance;
  readonly combatWrecks: readonly SalvageWreck[];
  readonly miners: NpcLocalMiningService;
  readonly pirates: LocalPirateTraffic;
  readonly drone: AsteroidSecurityDrone;
}

export type CareerMinerFactory = (
  location: WorldLocation,
  instance: LocalSpaceInstance,
  checkpoint?: LocalMinerCheckpoint
) => NpcLocalMiningService;

interface FieldAsteroidMotion {
  readonly id: string;
  readonly position: WorldPoint;
  readonly rotation: number;
  readonly velocity: WorldPoint;
  readonly angularVelocity: number;
}

export interface CareerAsteroidFieldCheckpoint {
  readonly version: 1;
  readonly backgroundAccumulator: number;
  readonly combatWrecksByLocation?: Readonly<Record<string, readonly SalvageWreck[]>>;
  readonly fields: Readonly<
    Record<
      string,
      {
        readonly miners: LocalMinerCheckpoint;
        readonly pirates: LocalPirateCheckpoint;
        readonly drone: SecurityDroneCheckpoint;
        readonly chunks?: readonly MiningChunk[];
        readonly asteroidMotion?: readonly FieldAsteroidMotion[];
      }
    >
  >;
}

/**
 * One authoritative local world per mining location. Scene mounts reference the
 * same instance and NPC services; they never create an alternate field economy.
 */
function restoredCombatWrecks(
  locations: readonly WorldLocation[],
  saved: CareerAsteroidFieldCheckpoint['combatWrecksByLocation']
): Map<string, SalvageWreck[]> {
  const restored = new Map<string, SalvageWreck[]>();
  for (const [id, wrecks] of Object.entries(saved ?? {})) {
    if (
      (!locations.some((location) => location.id === id) &&
        !id.startsWith('salvage-special-') &&
        !id.startsWith('salvage-distress-')) ||
      !Array.isArray(wrecks) ||
      wrecks.length > 512 ||
      wrecks.some(
        (wreck) =>
          !wreck.id.startsWith('combat-wreck-') ||
          !wreck.combatWreckVariant ||
          !isCombatWreckVariant(wreck.combatWreckVariant) ||
          (wreck.remainingLifetimeSeconds !== undefined &&
            (!Number.isFinite(wreck.remainingLifetimeSeconds) ||
              wreck.remainingLifetimeSeconds < 0 ||
              wreck.remainingLifetimeSeconds > COMBAT_WRECK_LIFETIME_SECONDS)) ||
          !Number.isFinite(wreck.position.x) ||
          !Number.isFinite(wreck.position.y) ||
          !Array.isArray(wreck.resources) ||
          wreck.resources.some(
            (resource: SalvageWreck['resources'][number]) =>
              !Number.isFinite(resource.remainingAmount)
          )
      )
    )
      throw new Error('Invalid saved combat wreck field');
    restored.set(id, cloneCareerJson([...wrecks]));
  }
  return restored;
}

function createFieldInstance(
  location: WorldLocation,
  claims: AsteroidClaimRegistry,
  initial?: LocalSpaceInstance
) {
  const seed = claims.seedFor(location.id, () =>
    initial?.sourceLocationId === location.id
      ? initial.seed
      : hashId('sojourn-field:' + location.id)
  );
  const instance =
    initial?.sourceLocationId === location.id
      ? initial
      : generateMiningSpace(location.id, seed, location.minedResourceIds);
  return instance;
}
function restoreAsteroidMotion(
  instance: LocalSpaceInstance,
  motion: readonly FieldAsteroidMotion[] | undefined
): void {
  // Older saves regenerate the seeded geometry. New saves retain live impacts.
  if (motion === undefined) return;
  if (!Array.isArray(motion) || motion.length > instance.asteroids.length)
    throw new Error('Invalid asteroid motion checkpoint');
  const byId = new Map(instance.asteroids.map((rock) => [rock.id, rock]));
  for (const entry of motion) {
    const rock = byId.get(entry?.id);
    if (
      !rock ||
      !Number.isFinite(entry.position?.x) ||
      !Number.isFinite(entry.position?.y) ||
      !Number.isFinite(entry.rotation) ||
      !Number.isFinite(entry.velocity?.x) ||
      !Number.isFinite(entry.velocity?.y) ||
      !Number.isFinite(entry.angularVelocity)
    )
      throw new Error('Invalid saved asteroid motion');
    rock.position = { ...entry.position };
    rock.rotation = entry.rotation;
    rock.physics.velocity = { ...entry.velocity };
    rock.physics.angularVelocity = entry.angularVelocity;
    byId.delete(entry.id);
  }
  // Bodies removed by combat stay absent on load; ambient payloads return at the next safe visit.
  for (let index = instance.asteroids.length - 1; index >= 0; index -= 1) {
    if (byId.has(instance.asteroids[index]!.id)) instance.asteroids.splice(index, 1);
  }
}

function createFieldDrone(
  instance: LocalSpaceInstance,
  saved: CareerAsteroidFieldCheckpoint['fields'][string] | undefined
): AsteroidSecurityDrone {
  // Patrol geometry is derived from the original field, not displaced rocks.
  const drone = saved
    ? AsteroidSecurityDrone.fromCheckpoint(
        instance.width,
        instance.height,
        instance.asteroids,
        saved.drone
      )
    : new AsteroidSecurityDrone(instance.width, instance.height, instance.asteroids);
  restoreAsteroidMotion(instance, saved?.asteroidMotion);
  return drone;
}

function validMiningChunkMotion(chunk: MiningChunk): boolean {
  return (
    Number.isFinite(chunk.ageSeconds) &&
    chunk.ageSeconds >= 0 &&
    Number.isFinite(chunk.position?.x) &&
    Number.isFinite(chunk.position?.y) &&
    Number.isFinite(chunk.velocity?.x) &&
    Number.isFinite(chunk.velocity?.y) &&
    typeof chunk.tractorActive === 'boolean' &&
    (chunk.tractorHardpointId === null || typeof chunk.tractorHardpointId === 'string')
  );
}

function restoreMiningChunks(
  instance: LocalSpaceInstance,
  saved: CareerAsteroidFieldCheckpoint['fields'][string] | undefined
): void {
  const chunks = saved?.chunks;
  if (chunks === undefined) return;
  if (!Array.isArray(chunks) || chunks.length > 10000) {
    throw new Error('Invalid saved mining chunks');
  }
  const ids = new Set<string>();
  for (const chunk of chunks) {
    const asteroid = instance.asteroids.find((entry) => entry.id === chunk.sourceAsteroidId);
    if (
      typeof chunk.id !== 'string' ||
      !chunk.id.startsWith('chunk-' + instance.seed + '-') ||
      ids.has(chunk.id) ||
      !asteroid?.deposits.some((entry) => entry.resourceId === chunk.resourceId) ||
      !Number.isFinite(chunk.amount) ||
      chunk.amount <= 0 ||
      !validMiningChunkMotion(chunk)
    ) {
      throw new Error('Invalid saved mining chunk');
    }
    ids.add(chunk.id);
  }
  instance.chunks.splice(0, instance.chunks.length, ...cloneCareerJson([...chunks]));
}

export class AsteroidFieldWorld {
  private readonly fields = new Map<string, AsteroidFieldRuntime>();
  private backgroundAccumulator = 0;
  private readonly combatWrecksByLocation = new Map<string, SalvageWreck[]>();
  private readonly wreckMotionFields = new Map<string, SalvageField>();

  constructor(
    locations: readonly WorldLocation[],
    claims: AsteroidClaimRegistry,
    miners: CareerMinerFactory,
    checkpoint?: CareerAsteroidFieldCheckpoint,
    npcs: readonly SectorNpcState[] = [],
    initial?: LocalSpaceInstance
  ) {
    if (checkpoint) {
      if (
        checkpoint.version !== 1 ||
        !Number.isFinite(checkpoint.backgroundAccumulator) ||
        checkpoint.backgroundAccumulator < 0 ||
        checkpoint.backgroundAccumulator >= 0.25 ||
        !checkpoint.fields ||
        typeof checkpoint.fields !== 'object' ||
        Array.isArray(checkpoint.fields)
      ) {
        throw new Error('Invalid asteroid field checkpoint');
      }
      const ids = locations.filter((location) => location.activities.mine).map((item) => item.id);
      if (
        Object.keys(checkpoint.fields).length !== ids.length ||
        ids.some((id) => !Object.hasOwn(checkpoint.fields, id))
      ) {
        throw new Error('Asteroid field checkpoint locations mismatch');
      }
      this.backgroundAccumulator = checkpoint.backgroundAccumulator;
      for (const [id, wrecks] of restoredCombatWrecks(
        locations,
        checkpoint.combatWrecksByLocation
      )) {
        this.combatWrecksByLocation.set(id, wrecks);
      }
    }
    for (const location of locations) {
      if (!location.activities.mine) continue;
      const instance = createFieldInstance(location, claims, initial);
      rememberMiningDebrisTemplate(instance);
      const seed = instance.seed;
      claims.restoreField(location.id, instance.asteroids);
      const saved = checkpoint?.fields[location.id];
      restoreMiningChunks(instance, saved);
      if (!this.combatWrecksByLocation.has(location.id))
        this.combatWrecksByLocation.set(location.id, []);
      const drone = createFieldDrone(instance, saved);
      this.fields.set(location.id, {
        combatWrecks: this.combatWrecksByLocation.get(location.id)!,
        locationId: location.id,
        instance,
        miners: miners(location, instance, saved?.miners),
        pirates: saved
          ? LocalPirateTraffic.fromCheckpoint(
              instance.width,
              instance.height,
              seed,
              npcs,
              saved.pirates
            )
          : new LocalPirateTraffic(instance.width, instance.height, seed),
        drone,
      });
    }
  }

  /** Capture every field, not only the currently mounted scene. */
  exportState(): CareerAsteroidFieldCheckpoint {
    const fields: Record<string, CareerAsteroidFieldCheckpoint['fields'][string]> = {};
    for (const [id, field] of this.fields) {
      fields[id] = {
        miners: field.miners.exportState(),
        pirates: field.pirates.exportState(),
        drone: field.drone.exportState(),
        asteroidMotion: field.instance.asteroids.map((rock) => ({
          id: rock.id,
          position: { ...rock.position },
          rotation: rock.rotation,
          velocity: { ...rock.physics.velocity },
          angularVelocity: rock.physics.angularVelocity,
        })),
        ...(field.instance.chunks.length ? { chunks: field.instance.chunks } : {}),
      };
    }
    return cloneCareerJson({
      version: 1 as const,
      backgroundAccumulator: this.backgroundAccumulator,
      combatWrecksByLocation: Object.fromEntries(this.combatWrecksByLocation),
      fields,
    });
  }

  combatWrecks(locationId: string): SalvageWreck[] {
    return this.combatWrecksByLocation.get(locationId) ?? [];
  }

  /** Called on a fresh, combat-free map visit, never by the continuous physics tick. */
  replenishAmbientDebris(locationId: string): number {
    const field = this.fields.get(locationId);
    return field ? replenishMiningDebris(field.instance, this.combatWrecks(locationId)) : 0;
  }

  registerCombatWrecks(locationId: string, wrecks: readonly SalvageWreck[]): void {
    const existing = this.combatWrecksByLocation.get(locationId) ?? [];
    const ids = new Set(existing.map((wreck) => wreck.id));
    for (const wreck of wrecks) {
      if (!wreck.combatWreckVariant || ids.has(wreck.id)) continue;
      existing.push(wreck);
      ids.add(wreck.id);
    }
    if (existing.length) this.combatWrecksByLocation.set(locationId, existing);
  }

  reconcileCombatWrecks(locationId: string, wrecks: readonly SalvageWreck[]): void {
    const recorded = this.combatWrecksByLocation.get(locationId) ?? [];
    const live = wrecks.filter((wreck) => wreck.combatWreckVariant !== undefined);
    const changed =
      recorded.length !== live.length || recorded.some((wreck, index) => wreck !== live[index]);
    if (changed) recorded.splice(0, recorded.length, ...live);
    this.combatWrecksByLocation.set(locationId, recorded);
    if (changed) {
      const field = this.wreckMotionFields.get(locationId);
      if (field) invalidateSalvagePhysics(field);
    }
  }

  advanceCombatWreckLifetime(
    deltaSeconds: number,
    onRemove: (locationId: string, ids: ReadonlySet<string>) => void
  ): void {
    const dt = Math.min(0.25, Math.max(0, deltaSeconds));
    if (!Number.isFinite(dt)) return;
    for (const [locationId, wrecks] of this.combatWrecksByLocation) {
      if (!wrecks.length) continue;
      const removed = new Set<string>();
      for (let i = wrecks.length - 1; i >= 0; i--) {
        const wreck = wrecks[i]!;
        wreck.remainingLifetimeSeconds = Math.max(
          0,
          (wreck.remainingLifetimeSeconds ?? COMBAT_WRECK_LIFETIME_SECONDS) - dt
        );
        if (
          wreck.remainingLifetimeSeconds > 0 &&
          wreck.resources.some((deposit) => deposit.remainingAmount > 0)
        )
          continue;
        removed.add(wreck.id);
        wrecks.splice(i, 1);
      }
      if (!removed.size) continue;
      const motion = this.wreckMotionFields.get(locationId);
      if (motion) invalidateSalvagePhysics(motion);
      onRemove(locationId, removed);
    }
  }

  /** Player navigation and shield contacts share the authoritative salvage wreck bodies. */
  combatWreckPhysicsBodies(locationId: string): readonly LocalAsteroid[] {
    const field = this.combatWreckMotionField(locationId);
    return field ? salvageFieldPhysicsBodies(field) : [];
  }

  /** Rebuild cached body adapters after the combat owner published new wreck poses. */
  refreshCombatWreckPhysics(locationId: string): void {
    const field = this.wreckMotionFields.get(locationId);
    if (field) invalidateSalvagePhysics(field);
  }

  /** Publish a mining-ship impact back to the recoverable wreck's saved pose. */
  syncCombatWreckContacts(locationId: string): void {
    const field = this.wreckMotionFields.get(locationId);
    if (field) syncSalvagePhysicsContacts(field);
  }

  private combatWreckMotionField(locationId: string): SalvageField | null {
    const wrecks = this.combatWrecksByLocation.get(locationId);
    if (!wrecks?.length) return null;
    let field = this.wreckMotionFields.get(locationId);
    if (!field || field.wrecks !== wrecks) {
      const mining = this.fields.get(locationId)?.instance;
      field = {
        id: 'combat-wreck-motion-' + locationId,
        sourceLocationId: locationId,
        seed: mining?.seed ?? 0,
        width: mining?.width ?? 2400,
        height: mining?.height ?? 1800,
        wrecks,
      };
      this.wreckMotionFields.set(locationId, field);
    }
    return field;
  }

  /** The same 3D spin, impulse and drift physics used in salvage maps.
   * Active salvage and embedded combat own their wreck poses themselves. */
  advanceCombatWreckMotion(
    deltaSeconds: number,
    skipLocationId?: string | null,
    combatLocations: ReadonlySet<string> = new Set()
  ): void {
    const dt = Math.min(0.05, Math.max(0, deltaSeconds));
    if (dt <= 0) return;
    if (skipLocationId) {
      const suspended = this.wreckMotionFields.get(skipLocationId);
      if (suspended) invalidateSalvagePhysics(suspended);
    }
    for (const [locationId, wrecks] of this.combatWrecksByLocation) {
      if (combatLocations.has(locationId)) {
        const suspended = this.wreckMotionFields.get(locationId);
        if (suspended) invalidateSalvagePhysics(suspended);
        continue;
      }
      if (locationId === skipLocationId || wrecks.length === 0) continue;
      const field = this.combatWreckMotionField(locationId);
      if (field) advanceSalvageContainerDrift(field, dt);
    }
  }

  field(locationId: string): AsteroidFieldRuntime | null {
    return this.fields.get(locationId) ?? null;
  }

  /** Read authoritative fields for checkpoint capture, including offscreen ore. */
  forEachField(visit: (field: AsteroidFieldRuntime) => void): void {
    for (const field of this.fields.values()) visit(field);
  }

  /** Active maps use their frame delta; other fields advance in bounded steps. */
  tick(
    deltaSeconds: number,
    activeLocationId: string | null,
    onStep: (field: AsteroidFieldRuntime, seconds: number) => void,
    warmLocationId: string | null = null
  ): void {
    const dt = Math.min(0.25, Math.max(0, deltaSeconds));
    if (dt <= 0) return;
    const active = activeLocationId ? this.fields.get(activeLocationId) : null;
    if (active)
      measurePerformance('sim.field.active-step', () => onStep(active, Math.min(dt, 0.08)));
    const start = this.backgroundAccumulator;
    const end = start + dt;
    this.backgroundAccumulator = end >= 0.25 ? end - 0.25 : end;
    // Stable field order gives each field a fixed phase in the existing 250 ms cycle.
    // Abstract fields advance the same quarter second in one worker pass.
    // Warm fields retain the four established physical substeps.
    const advanceWindow = (from: number, to: number) => {
      let index = 0;
      for (const field of this.fields.values()) {
        const phase = (0.25 * ++index) / this.fields.size;
        if (field === active || phase <= from || phase > to) continue;
        measurePerformance('sim.field.background-field', () => {
          const lod = fieldSimulationLod(field.locationId, activeLocationId, warmLocationId);
          withFieldSimulationLod(lod, () => {
            const steps = lod === 'abstract' ? 1 : 4;
            for (let i = 0; i < steps; i++) onStep(field, 0.25 / steps);
          });
        });
      }
    };
    measurePerformance('sim.field.background-batch', () => {
      advanceWindow(start, Math.min(end, 0.25));
      if (end > 0.25) advanceWindow(0, end - 0.25);
    });
  }
}
