import { isUncrewedDrone } from '../../core/security-drone';
import { boundedSimulationStep, COMBAT_STEP_SECONDS } from '../../core/simulation-step';
import type { FleetCombatContacts } from './strategic-combat-service-types';
import { claimAsteroidImpactPair, type AsteroidImpactClaim } from './field-contact-authority';
import { reviewShipContact } from './combat-contact-review';
import { shipContact } from './combat-ship-contact-geometry';
import { advanceCombatAsteroids } from './combat-asteroid-motion';
import { resolveCombatBystanderContacts } from './combat-bystander-contacts';
import type { StrategicCombatBystander } from './strategic-combat-bystander-types';
import { applyCombatRamImpact } from './combat-ram-impact';
import { advanceCombatPower } from './combat-power-service';
import { resolveRuntimeWinner } from './combat-runtime-winner';
import { pulseCombatTractor } from './combat-tractor-pulse';
import {
  maybeLaunchTractorAsteroid,
  advanceThrownAsteroids,
} from './combat-tractor-asteroid-throw';
import { advanceCombatGrapple, fireCombatGrapple } from './combat-grapple-service';
import { advanceCombatGrappleTether, canDockGrappledShips } from './combat-grapple-physics';
import { advanceShieldImpacts } from '../shields/shield-service';
import type { StrategicCombatRuntime, StrategicCombatSide } from './strategic-combat-types';
import { distance } from './strategic-combat-geometry';
import { runtimeEnemy, runtimeCombatant } from './strategic-combat-runtime';
import {
  moveCombatant,
  resolveCombatantCollision,
  resolveArenaObstacles,
} from './strategic-combat-movement';
import { moveCombatantToStation } from './combat-station-movement';
import { maybeAttemptBoarding } from './combat-boarding-ai';
import { setBoardingApproach } from './combat-boarding-approach';
import {
  recordCombatLog,
  reviewAndExecute,
  recordCombatMotion,
  reviewShieldBreakthroughs,
  reviewSubsystemBreakthroughs,
} from './strategic-combat-telemetry';
import { maybeDropRuntimeMine, advanceRuntimeMines } from './strategic-combat-mines';
import { advanceRuntimeWeapons, advanceRuntimeProjectiles } from './strategic-combat-weapons';
export function advanceRuntimeBeams(runtime: StrategicCombatRuntime, deltaSeconds: number): void {
  for (let index = runtime.beams.length - 1; index >= 0; index -= 1) {
    runtime.beams[index]!.ttlSeconds -= deltaSeconds;
    if (runtime.beams[index]!.ttlSeconds <= 0) runtime.beams.splice(index, 1);
  }
}
const duelSides = ['attacker', 'defender'] as const;

function updateCombatAsteroidThrows(
  runtime: StrategicCombatRuntime,
  dt: number,
  sides: readonly StrategicCombatSide[],
  drivenSide?: StrategicCombatSide
): void {
  for (const side of sides) {
    const ship = runtimeCombatant(runtime, side);
    if (ship.powerFault !== 'total') {
      maybeLaunchTractorAsteroid(runtime, side, ship, runtimeEnemy(runtime, side));
    }
  }
  advanceThrownAsteroids(runtime, dt, drivenSide);
  for (const side of sides) {
    pulseCombatTractor(
      runtime,
      side,
      runtimeCombatant(runtime, side),
      runtimeEnemy(runtime, side),
      dt
    );
  }
}
function recordLatestCombatImpact(runtime: StrategicCombatRuntime): void {
  if (runtime.lastImpact && runtime.lastImpact.serial !== runtime.lastLoggedImpact) {
    runtime.lastLoggedImpact = runtime.lastImpact.serial;
    recordCombatLog(
      runtime,
      runtime.lastImpact.target,
      'impact',
      runtime.lastImpact.layer +
        ' · ' +
        Math.round(runtime.lastImpact.damage) +
        ' HP' +
        (runtime.lastImpact.subsystem ? ' · ' + runtime.lastImpact.subsystem : '')
    );
  }
}
/** Grapple is a physical constraint, not an alternate combat update loop. */
function advanceRuntimeGrapple(
  runtime: StrategicCombatRuntime,
  dt: number,
  drivenSide?: StrategicCombatSide,
  contacts?: FleetCombatContacts
): boolean {
  if (!runtime.grapple) return false;
  const owner = runtime.grapple.owner;
  if (drivenSide && owner !== drivenSide) return false;
  const initiator = runtimeCombatant(runtime, owner);
  const victim = runtimeEnemy(runtime, owner);
  runtime.grapple = advanceCombatGrapple(runtime.grapple, initiator.position, victim.position, dt);
  if (!runtime.grapple.resolved) return false;
  if (!runtime.grapple.success) {
    runtime.lastEvent = 'GREIFHAKEN > AM RUMPF ABGEPRALLT';
    runtime.grapple = null;
    return false;
  }
  if (contacts?.claimGrapple(initiator.setup.id, victim.setup.id) === false) return false;
  runtime.grapple = advanceCombatGrappleTether(runtime.grapple, initiator, victim, dt);
  if (!canDockGrappledShips(initiator, victim)) return false;
  const sharedX = (initiator.velocity.x + victim.velocity.x) / 2;
  const sharedY = (initiator.velocity.y + victim.velocity.y) / 2;
  initiator.velocity.x = sharedX;
  initiator.velocity.y = sharedY;
  victim.velocity.x = sharedX;
  victim.velocity.y = sharedY;
  runtime.boardingInitiator = owner;
  runtime.winner = owner;
  runtime.outcomeReason = 'boarding';
  recordCombatLog(runtime, owner, 'action', 'BOARDING_COUPLED');
  runtime.lastEvent = 'GREIFHAKEN > SCHIFFE GEKOPPELT · ENTERKAMPF';
  return true;
}
function advanceCombatContacts(
  runtime: StrategicCombatRuntime,
  bystanders: readonly StrategicCombatBystander[],
  sides: readonly StrategicCombatSide[],
  claimImpact: AsteroidImpactClaim,
  drivenSide?: StrategicCombatSide,
  contacts?: FleetCombatContacts
): void {
  const contact = shipContact(runtime.attacker, runtime.defender);
  applyCombatRamImpact(runtime, contacts?.claimRamImpact, contacts?.elapsedSeconds);
  reviewShipContact(
    runtime,
    (ship, enemy, side) => reviewAndExecute(runtime, ship, enemy, side),
    drivenSide,
    contact
  );
  const separated = resolveCombatantCollision(
    runtime.attacker,
    runtime.defender,
    contacts?.claimHullContact,
    contact
  );
  for (const side of sides) {
    resolveCombatBystanderContacts(
      runtimeCombatant(runtime, side),
      bystanders,
      contacts?.resolveFleetBystander,
      contacts?.claimHullContact
    );
  }
  // Pair separation may have pushed an actor against a different rock.
  // Keep the correction pass, sharing the movement phase's impact claims.
  for (const side of sides)
    resolveArenaObstacles(runtimeCombatant(runtime, side), runtime.arena, claimImpact);
  if (drivenSide && separated)
    resolveArenaObstacles(runtimeEnemy(runtime, drivenSide), runtime.arena, claimImpact);
}

function advanceCombatAttacks(
  runtime: StrategicCombatRuntime,
  dt: number,
  sides: readonly StrategicCombatSide[],
  drivenSide?: StrategicCombatSide,
  coupled?: boolean,
  contacts?: FleetCombatContacts
): void {
  updateCombatAsteroidThrows(runtime, dt, sides, drivenSide);
  for (const side of sides) {
    const ship = runtimeCombatant(runtime, side);
    if (ship.powerFault !== 'total') {
      maybeDropRuntimeMine(runtime, side, ship, runtimeEnemy(runtime, side), dt);
    }
  }
  const previousSubsystems = [
    runtime.attacker.subsystems.engine,
    runtime.attacker.subsystems.tractor,
    runtime.defender.subsystems.engine,
    runtime.defender.subsystems.tractor,
  ] as const;
  for (const side of sides) {
    advanceRuntimeWeapons(
      runtime,
      side,
      runtimeCombatant(runtime, side),
      runtimeEnemy(runtime, side),
      dt
    );
  }
  advanceRuntimeProjectiles(runtime, dt);
  advanceRuntimeMines(runtime, dt);
  reviewSubsystemBreakthroughs(runtime, previousSubsystems);
  if (!coupled)
    maybeAttemptBoarding(
      runtime,
      (side) => tryFireGrapple(runtime, side),
      contacts?.externalTarget
        ? sides.filter((side) => !contacts.externalTarget?.(runtimeEnemy(runtime, side).setup.id))
        : sides,
      contacts?.additionalBoardingHostiles
    );
}

function updateCombatOutcome(
  runtime: StrategicCombatRuntime,
  drivenSide?: StrategicCombatSide
): void {
  resolveRuntimeWinner(runtime);
  // A target's escape is authoritative only in the service that drives it.
  if (drivenSide && runtime.outcomeReason === 'escape' && runtime.winner === drivenSide) {
    runtime.winner = null;
    runtime.outcomeReason = null;
  }
  recordLatestCombatImpact(runtime);
  if (runtime.winner) recordCombatLog(runtime, 'system', 'result', runtime.lastEvent);
}

function boardingDrivers(
  runtime: StrategicCombatRuntime,
  driven: readonly StrategicCombatSide[],
  isBoarding?: (id: string) => boolean
) {
  const attacker = isBoarding?.(runtime.attacker.setup.id) ?? false;
  const defender = isBoarding?.(runtime.defender.setup.id) ?? false;
  const coupled = attacker || defender;
  return {
    coupled,
    sides: coupled ? driven.filter((side) => !(side === 'attacker' ? attacker : defender)) : driven,
  };
}

function stepAsteroidImpactClaim(contacts?: FleetCombatContacts): AsteroidImpactClaim {
  const claimed = new Set<string>();
  return (
    contacts?.claimAsteroidImpact ??
    ((shipId, asteroidId) => claimAsteroidImpactPair(claimed, shipId, asteroidId))
  );
}

function advanceCombatMovement(
  runtime: StrategicCombatRuntime,
  sides: readonly StrategicCombatSide[],
  dt: number,
  claimImpact: AsteroidImpactClaim,
  budget: FleetCombatContacts['planningBudget'],
  stationTarget?: FleetCombatContacts['stationTarget']
): void {
  for (const side of sides) {
    const ship = runtimeCombatant(runtime, side);
    const station = stationTarget?.(ship.setup.id);
    if (station) {
      moveCombatantToStation(ship, station, runtime.arena, dt, claimImpact, budget);
      continue;
    }
    moveCombatant(
      runtimeCombatant(runtime, side),
      runtimeEnemy(runtime, side),
      side,
      dt,
      runtime.arena,
      runtime.mines,
      claimImpact,
      budget,
      runtime.grapple !== null
    );
  }
}

function advanceDrivenShieldImpacts(
  runtime: StrategicCombatRuntime,
  sides: readonly StrategicCombatSide[],
  dt: number
): void {
  for (const side of sides) {
    const ship = runtimeCombatant(runtime, side);
    ship.shieldImpacts = advanceShieldImpacts(ship.shieldImpacts, dt);
    if (ship.ramShieldImpacts) {
      ship.ramShieldImpacts = advanceShieldImpacts(ship.ramShieldImpacts, dt);
    }
  }
}

function reviewDrivenTactics(
  runtime: StrategicCombatRuntime,
  sides: readonly StrategicCombatSide[],
  contacts?: FleetCombatContacts
): void {
  for (const side of sides) {
    const ship = runtimeCombatant(runtime, side);
    if (ship.powerFault !== 'total' && !contacts?.stationTarget?.(ship.setup.id))
      reviewAndExecute(runtime, ship, runtimeEnemy(runtime, side), side);
  }
}

function attackingSides(
  runtime: StrategicCombatRuntime,
  sides: readonly StrategicCombatSide[],
  contacts?: FleetCombatContacts
): readonly StrategicCombatSide[] {
  return contacts?.stationTarget
    ? sides.filter((side) => !contacts.stationTarget?.(runtimeCombatant(runtime, side).setup.id))
    : sides;
}

export function tickStrategicCombat(
  runtime: StrategicCombatRuntime,
  deltaSeconds: number,
  bystanders: readonly StrategicCombatBystander[],
  sharedArenaPhysics: boolean,
  drivenSide?: StrategicCombatSide,
  contacts?: FleetCombatContacts
): void {
  if (runtime.winner || !Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return;
  if (sharedArenaPhysics && (runtime.attacker.hullHp <= 0 || runtime.defender.hullHp <= 0)) {
    resolveRuntimeWinner(runtime);
    return;
  }
  const dt = boundedSimulationStep(deltaSeconds, COMBAT_STEP_SECONDS);
  const driven = drivenSide ? [drivenSide] : duelSides;
  const boarding = boardingDrivers(runtime, driven, contacts?.isBoarding);
  const { coupled } = boarding;
  const sides = boarding.sides.filter(
    (side) => contacts?.claimActorTick?.(runtimeCombatant(runtime, side).setup.id) !== false
  );
  if (sides.length === 0) return;
  const claimImpact = stepAsteroidImpactClaim(contacts);
  // Active native duels (including fleet drivers and career encounters) never
  // recharge shields. Free-flight systems own recovery after the encounter.
  const previousShields = [runtime.attacker.shieldHp, runtime.defender.shieldHp];
  runtime.elapsedSeconds += dt;
  for (const side of sides) {
    const ship = runtimeCombatant(runtime, side);
    if (advanceCombatPower(ship, dt)) {
      recordCombatLog(runtime, side, 'state', 'ENERGIEÜBERLAST · ' + ship.powerFault);
    }
  }
  if (!sharedArenaPhysics) advanceCombatAsteroids(runtime.arena, dt);
  advanceDrivenShieldImpacts(runtime, sides, dt);
  advanceRuntimeBeams(runtime, dt);
  reviewDrivenTactics(runtime, sides, contacts);
  advanceCombatMovement(
    runtime,
    sides,
    dt,
    claimImpact,
    contacts?.planningBudget,
    contacts?.stationTarget
  );
  if (!coupled) {
    if (advanceRuntimeGrapple(runtime, dt, drivenSide, contacts)) return;
    advanceCombatContacts(runtime, bystanders, sides, claimImpact, drivenSide, contacts);
  }
  advanceCombatAttacks(
    runtime,
    dt,
    attackingSides(runtime, sides, contacts),
    drivenSide,
    coupled,
    contacts
  );
  reviewShieldBreakthroughs(runtime, previousShields);
  recordCombatMotion(runtime);
  updateCombatOutcome(runtime, drivenSide);
}
export function tryFireGrapple(
  runtime: StrategicCombatRuntime,
  side: 'attacker' | 'defender'
): boolean {
  if (runtime.winner || runtime.grapple || runtime.grappleUsed[side]) return false;
  if (runtimeCombatant(runtime, side).powerFault === 'total') return false;
  const attacker = runtimeCombatant(runtime, side);
  const victim = runtimeEnemy(runtime, side);
  if (isUncrewedDrone(attacker.setup.id, attacker.setup.shipId)) return false;
  if (isUncrewedDrone(victim.setup.id, victim.setup.shipId)) return false;
  if (distance(attacker.position, victim.position) > 900) return false;
  const launched = fireCombatGrapple(
    side,
    attacker.position,
    victim.position,
    victim.shieldHp,
    victim.hullHp,
    victim.hullMaxHp,
    false,
    runtime.random
  );
  if (!launched) return false;
  runtime.grappleUsed[side] = true;
  setBoardingApproach(attacker, null, runtime.elapsedSeconds);
  setBoardingApproach(victim, null, runtime.elapsedSeconds);
  runtime.grapple = launched;
  runtime.combatLog.push({
    timeSeconds: Number(runtime.elapsedSeconds.toFixed(2)),
    side,
    event: 'action',
    detail: 'BOARDING_ATTEMPT',
  });
  runtime.lastEvent = launched.success
    ? 'GREIFHAKEN > TREFFER · ZIEL WIRD HERANGEZOGEN'
    : 'GREIFHAKEN > WURF ABGEFEUERT';
  return true;
}
