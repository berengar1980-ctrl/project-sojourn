import { combatBoardingCrew } from './combat-boarding-crew';
import { contactToWorld } from '../../core/combat-contact-anchor';
import {
  hasClearTractorPath,
  isTractorLocked,
  tractorWithinReleaseRange,
} from './combat-tractor-pulse';
import type {
  CombatBeamSnapshot,
  PendingVolley,
  CombatImpactSnapshot,
  StrategicCombatRuntime,
  StrategicCombatSnapshot,
  MutableCombatant,
} from './strategic-combat-types';
import { combatTractorAnchor } from './combat-inertial-thrust';
import { snapshot } from './strategic-combat-geometry';
import { runtimeEnemy } from './strategic-combat-runtime';
import { mineDetection } from './strategic-combat-movement';
import { weaponMuzzle } from './combat-weapon-geometry';

function snapshotArenaAsteroid(
  rock: NonNullable<StrategicCombatRuntime['arena']['asteroids']>[number]
) {
  return {
    ...rock,
    position: { ...rock.position },
    velocity: { ...rock.velocity },
    ...(rock.physics
      ? {
          physics: {
            ...rock.physics,
            centerOfMassOffset: { ...rock.physics.centerOfMassOffset },
            velocity: { ...rock.physics.velocity },
          },
        }
      : {}),
    ...(rock.rotation3d ? { rotation3d: { ...rock.rotation3d } } : {}),
    ...(rock.spin3d ? { spin3d: { ...rock.spin3d } } : {}),
  };
}

/** Only sustained visual links follow the live emitter; detached shots keep their launch origin. */
export function snapshotBeamOrigin(beam: CombatBeamSnapshot, source: MutableCombatant) {
  if (beam.kind === 'tractor') return { ...source.position };
  if (beam.family === 'ion_laser') return weaponMuzzle(source, beam.weaponIndex);
  return { ...beam.origin };
}

/** Successful sustained beams follow the target's original local contact. */
export function snapshotBeamEnd(beam: CombatBeamSnapshot, target: MutableCombatant) {
  if (beam.kind === 'tractor') return { ...target.position };
  if (beam.family === 'ion_laser' && !beam.missed && beam.targetLocal) {
    return contactToWorld(beam.targetLocal, target);
  }
  return { ...beam.end };
}

function visibleTractorPulse(beam: CombatBeamSnapshot, runtime: StrategicCombatRuntime): boolean {
  if (beam.kind !== 'tractor') return true;
  const source = runtime[beam.owner];
  const target = runtimeEnemy(runtime, beam.owner);
  return (
    tractorWithinReleaseRange(target, source) &&
    hasClearTractorPath(source.position, target.position, runtime.arena)
  );
}

/** Active tractor links are projected from the real command, never added to runtime weapons. */
function snapshotCombatBeams(runtime: StrategicCombatRuntime): CombatBeamSnapshot[] {
  const beams: CombatBeamSnapshot[] = runtime.beams
    .filter((beam) => visibleTractorPulse(beam, runtime))
    .map((beam) => ({
      ...beam,
      origin: snapshotBeamOrigin(beam, runtime[beam.owner]),
      end: snapshotBeamEnd(beam, runtimeEnemy(runtime, beam.owner)),
    }));
  if (runtime.winner !== null) return beams.filter((beam) => beam.kind !== 'tractor');
  for (const [index, owner] of (['attacker', 'defender'] as const).entries()) {
    const source = runtime[owner];
    const target = runtimeEnemy(runtime, owner);
    const continuous = {
      owner,
      kind: 'tractor' as const,
      family: 'pulse_laser' as const,
      origin: { ...source.position },
      weaponIndex: -1,
      ttlSeconds: 1,
      maxTtlSeconds: 1,
      tractorElapsedSeconds: runtime.elapsedSeconds,
    };
    if (isTractorLocked(target, source, runtime.arena)) {
      beams.push({
        ...continuous,
        id: -1 - index,
        end: { ...target.position },
        tractorMotion: 'pull',
      });
    }
    const anchor = combatTractorAnchor(source);
    if (anchor && source.hullHp > 0 && source.boostActive && source.powerFault !== 'total') {
      beams.push({
        ...continuous,
        id: -3 - index,
        end: { ...anchor.position },
        tractorMotion: 'push',
      });
    }
  }
  return beams;
}

function flightSnapshot(runtime: StrategicCombatRuntime, pending?: PendingVolley) {
  const group = pending ?? runtime;
  const identity = pending
    ? { sourceShipId: pending.sourceId, targetShipId: pending.targetId }
    : undefined;
  const aim = pending?.aim;
  return {
    projectiles: group.projectiles.map((projectile) => ({
      ...identity,
      id: projectile.id,
      owner: projectile.owner,
      kind: projectile.kind,
      family: projectile.family,
      origin: { ...projectile.origin },
      position: { ...projectile.position },
      target: {
        ...(aim ?? projectile.visualAim ?? runtimeEnemy(runtime, projectile.owner).position),
      },
      ttlSeconds: projectile.ttlSeconds,
      ...(projectile.missileAgeSeconds === undefined
        ? {}
        : { missileAgeSeconds: projectile.missileAgeSeconds }),
      direction: { ...projectile.direction },
      missed: projectile.missed === true,
    })),

    thrownAsteroids: group.thrownAsteroids.map(({ heldRock: _rock, heldMine: _mine, ...rock }) => ({
      ...rock,
      ...identity,
      ...(rock.rotation3d ? { rotation3d: { ...rock.rotation3d } } : {}),
      ...(rock.mineDefinition ? { mineDefinition: { ...rock.mineDefinition } } : {}),
      position: { ...rock.position },
      velocity: { ...rock.velocity },
      origin: { ...rock.origin },
    })),
    mines: group.mines.map((mine) => ({
      ...identity,
      id: mine.id,
      owner: mine.owner,
      mineId: mine.definition.id,
      kind: mine.definition.kind,
      name: mine.definition.name,
      tier: mine.definition.tier,
      position: { ...mine.position },
      armed: mine.armedSeconds <= 0,
      ...(mine.homingHeading === undefined ? {} : { homingHeading: mine.homingHeading }),
      ...(mine.homingSpeed === undefined ? {} : { homingSpeed: mine.homingSpeed }),
      radius: mine.definition.triggerRadiusMeters,
      detection: (
        identity ? identity.sourceShipId === runtime.attacker.setup.id : mine.owner === 'attacker'
      )
        ? 'identified'
        : mineDetection(mine.definition, runtime.attacker, mine.position),
    })),
  };
}
function copyImpact(hit: CombatImpactSnapshot) {
  return {
    ...hit,
    position: { ...hit.position },
    ...(hit.targetLocal ? { targetLocal: { ...hit.targetLocal } } : {}),
    ...(hit.mineBlast ? { mineBlast: { ...hit.mineBlast } } : {}),
  };
}
export function runtimeSnapshot(runtime: StrategicCombatRuntime): StrategicCombatSnapshot {
  const flights = flightSnapshot(runtime);
  for (const pending of runtime.pending ?? []) {
    const previous = flightSnapshot(runtime, pending);
    flights.projectiles.push(...previous.projectiles);
    flights.mines.push(...previous.mines);
    flights.thrownAsteroids.push(...previous.thrownAsteroids);
  }
  const escapeGate =
    runtime.attacker.escapeGate ?? runtime.defender.escapeGate ?? runtime.arena.exitPoint!;
  return {
    attacker: {
      ...snapshot(runtime.attacker),
      ...(runtime.boardingInitiator
        ? { boardingCrew: combatBoardingCrew(runtime.attacker.setup) }
        : {}),
      tractorLocked: isTractorLocked(runtime.attacker, runtime.defender, runtime.arena),
    },
    defender: {
      ...snapshot(runtime.defender),
      ...(runtime.boardingInitiator
        ? { boardingCrew: combatBoardingCrew(runtime.defender.setup) }
        : {}),
      tractorLocked: isTractorLocked(runtime.defender, runtime.attacker, runtime.arena),
    },
    elapsedSeconds: runtime.elapsedSeconds,
    exitPoint: { ...escapeGate },
    winner: runtime.winner,
    outcomeReason: runtime.outcomeReason ?? null,
    boardingInitiator: runtime.boardingInitiator,
    grapple: runtime.grapple
      ? {
          ...runtime.grapple,
          origin: { ...runtime.grapple.origin },
          target: { ...runtime.grapple.target },
        }
      : null,
    grappleUsed: { ...runtime.grappleUsed },
    lastEvent: runtime.lastEvent,
    combatLog: runtime.combatLog.slice(-80).map((entry) => ({ ...entry })),
    projectiles: flights.projectiles,
    beams: snapshotCombatBeams(runtime),
    thrownAsteroids: flights.thrownAsteroids,
    mines: flights.mines,
    lastImpact: runtime.lastImpact ? copyImpact(runtime.lastImpact) : null,
    recentImpacts: runtime.recentImpacts.map(copyImpact),
    arena: {
      width: runtime.arena.width,
      height: runtime.arena.height,
      obstacles: (runtime.arena.obstacles ?? []).map(({ onWeaponHit: _hit, ...obstacle }) => ({
        ...obstacle,
        ...(obstacle.velocity ? { velocity: { ...obstacle.velocity } } : {}),
        position: { ...obstacle.position },
      })),
      asteroids: (runtime.arena.asteroids ?? []).map(snapshotArenaAsteroid),
      ...(runtime.arena.backdropSeed !== undefined
        ? { backdropSeed: runtime.arena.backdropSeed }
        : {}),
    },
  };
}
