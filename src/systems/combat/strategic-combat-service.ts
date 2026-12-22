import { retainOrdnance, advancePendingOrdnance } from './fleet-ordnance';
import { boardingVictoryChance } from './combat-boarding-crew';
import { retargetNativeFleetSurvivor, redirectNativeFleetTarget } from './native-fleet-retarget';
import { runtimeSnapshot } from './strategic-combat-runtime-snapshot';
import { resetCombatManeuverPlan } from './combat-maneuver-state';
import { velocityFromHeading } from '../../core/physical-ship-state';
import {
  captureCareerStrategicCombat,
  stageCareerStrategicCombat,
  type CareerStrategicCombatCheckpoint,
} from './career-strategic-combat-checkpoint';
import type { StrategicCombatBystander } from './strategic-combat-bystander-types';
import type {
  CombatTactic,
  StrategicCombatArenaOptions,
  StrategicCombatRuntime,
  StrategicCombatantSetup,
  MutableCombatant,
  StrategicCombatSide,
} from './strategic-combat-types';
import type { StrategicCombatService } from './strategic-combat-service-types';
import { createCombatant, createRng, hashSeed } from './strategic-combat-geometry';
import { runtimeCombatant, runtimeEnemy } from './strategic-combat-runtime';
import { buildCombatArena } from './strategic-combat-arena';
import { recordCombatLog } from './strategic-combat-telemetry';
import { advanceRuntimeBeams, tickStrategicCombat, tryFireGrapple } from './strategic-combat-step';
import { advanceRuntimeProjectiles, launchRuntimeWarningShot } from './strategic-combat-weapons';
import { advanceWeaponCooldowns } from './combat-weapon-fire-control';
import { boundedSimulationStep, COMBAT_STEP_SECONDS } from '../../core/simulation-step';
export type { StrategicCombatSide } from './strategic-combat-types';
export type { CombatTactic } from './strategic-combat-types';
export type { CombatImpactLayer } from './strategic-combat-types';
export type { CombatProjectileKind } from './strategic-combat-types';
export type { CombatBeamKind } from './strategic-combat-types';
export type { CombatPoint } from './strategic-combat-types';
export type { CombatShieldGeometry } from './strategic-combat-types';
export type { StrategicCombatantSetup } from './strategic-combat-types';
export type { StrategicCombatantSnapshot } from './strategic-combat-types';
export type { CombatProjectileSnapshot } from './strategic-combat-types';
export type { CombatBeamSnapshot } from './strategic-combat-types';
export type { CombatMineSnapshot } from './strategic-combat-types';
export type { CombatImpactSnapshot } from './strategic-combat-types';
export type { StrategicCombatSnapshot } from './strategic-combat-types';
export type { StrategicCombatObstacle } from './strategic-combat-types';
export type { StrategicCombatArenaOptions } from './strategic-combat-types';
export type { StrategicCombatService } from './strategic-combat-service-types';
export { createCombatShieldGeometry } from './strategic-combat-geometry';
function createStrategicCombatRuntime(
  attackerSetup: StrategicCombatantSetup,
  defenderSetup: StrategicCombatantSetup,
  seed: number,
  arenaOptions?: StrategicCombatArenaOptions,
  externalDefender?: MutableCombatant,
  externalAttacker?: MutableCombatant
): StrategicCombatRuntime {
  const escapeArena = buildCombatArena(attackerSetup, defenderSetup, seed, arenaOptions);
  const random = createRng(seed);
  const runtime: StrategicCombatRuntime = {
    seed,
    randomCalls: 0,
    arena: escapeArena,
    attacker: externalAttacker ?? createCombatant(attackerSetup, 'attacker', escapeArena),
    defender: externalDefender ?? createCombatant(defenderSetup, 'defender', escapeArena),
    random: () => {
      runtime.randomCalls += 1;
      return random();
    },
    projectiles: [],
    beams: [],
    mines: [],
    thrownAsteroids: [],
    elapsedSeconds: 0,
    winner: null,
    outcomeReason: null,
    boardingInitiator: null,
    grapple: null,
    grappleUsed: { attacker: false, defender: false },
    lastEvent: 'Kampfkontakt hergestellt',
    combatLog: [],
    firstPlanner: seed % 2 === 0 ? 'attacker' : 'defender',
    lastLoggedImpact: 0,
    lastLoggedSampleSecond: -1,
    projectileSerial: 0,
    beamSerial: 0,
    mineSerial: 0,
    impactSerial: 0,
    lastImpact: null,
    recentImpacts: [],
  };
  return runtime;
}
function initializeStrategicCombatLog(
  runtime: StrategicCombatRuntime,
  attackerSetup: StrategicCombatantSetup,
  defenderSetup: StrategicCombatantSetup,
  seed: number
): void {
  runtime.attacker.nextStrategyReviewAt = runtime.firstPlanner === 'attacker' ? 0 : 4;
  runtime.defender.nextStrategyReviewAt = runtime.firstPlanner === 'defender' ? 0 : 4;
  recordCombatLog(
    runtime,
    'system',
    'start',
    'Seed ' + seed + ' · erste Analyse ' + runtime.firstPlanner
  );
  for (const [side, setup] of [
    ['attacker', attackerSetup],
    ['defender', defenderSetup],
  ] as const) {
    recordCombatLog(
      runtime,
      side,
      'start',
      setup.name +
        ' · Schiff ' +
        setup.shipId +
        ' · Tempo ' +
        (setup.combatSpeed ?? 120) +
        ' · Schild ' +
        setup.shieldHp +
        ' · Hülle ' +
        setup.hullHp +
        ' · Waffen ' +
        setup.weapons
          .map((weapon) => weapon.name + ' (' + (weapon.weapon?.rangeMeters ?? 0) + 'm)')
          .join(', ')
    );
  }
}

function settleNpcBoarding(runtime: StrategicCombatRuntime, bothDestroyed: boolean): void {
  const initiator = runtime.boardingInitiator;
  if (!initiator) return;
  if (bothDestroyed) {
    runtime.attacker.hullHp = 0;
    runtime.defender.hullHp = 0;
    runtime.winner = 'draw';
    runtime.lastEvent = 'ENTERKAMPF > BEIDE GEKOPPELTEN SCHIFFE ZERSTÖRT';
  } else {
    const chance = boardingVictoryChance(runtime.attacker.setup, runtime.defender.setup);
    const winner = runtime.random() < chance ? 'attacker' : 'defender';
    runtimeEnemy(runtime, winner).hullHp = 0;
    runtime.winner = winner;
    runtime.lastEvent = 'ENTERKAMPF > ' + runtimeCombatant(runtime, winner).setup.name + ' SIEGT';
  }
  runtime.outcomeReason = 'destruction';
  runtime.boardingInitiator = null;
  runtime.grapple = null;

  recordCombatLog(runtime, 'system', 'result', runtime.lastEvent);
}

function resumeBoardedCombat(runtime: StrategicCombatRuntime): boolean {
  if (runtime.outcomeReason !== 'boarding' || runtime.boardingInitiator === null) return false;
  if (runtime.attacker.hullHp <= 0 || runtime.defender.hullHp <= 0) return false;
  runtime.winner = null;
  runtime.outcomeReason = null;
  runtime.boardingInitiator = null;
  runtime.grapple = null;
  runtime.grappleUsed.attacker = true;
  runtime.grappleUsed.defender = true;
  const dx = runtime.defender.position.x - runtime.attacker.position.x;
  const dy = runtime.defender.position.y - runtime.attacker.position.y;
  const length = Math.max(0.01, Math.hypot(dx, dy));
  const x = dx / length;
  const y = dy / length;
  runtime.attacker.position.x -= x * 45;
  runtime.attacker.position.y -= y * 45;
  runtime.defender.position.x += x * 45;
  runtime.defender.position.y += y * 45;
  resetCombatManeuverPlan(runtime.attacker, runtime.elapsedSeconds);
  resetCombatManeuverPlan(runtime.defender, runtime.elapsedSeconds);
  runtime.lastEvent = 'GREIFHAKEN GELOEST · RAUMGEFECHT FORTGESETZT';
  recordCombatLog(runtime, 'system', 'action', 'BOARDING_RETREAT_RESUMED');
  return true;
}

function setCombatTactic(
  runtime: StrategicCombatRuntime,
  side: StrategicCombatSide,
  tactic: CombatTactic
): void {
  const combatant = runtimeCombatant(runtime, side);
  if (runtime.winner) return;
  if (combatant.combatTacticLocked && combatant.tactic === tactic) return;
  combatant.tactic = tactic;
  combatant.combatTacticLocked = true;
  // Player orders have immediate authority over the previous AI plan.
  resetCombatManeuverPlan(combatant, runtime.elapsedSeconds);
  delete combatant.escapeGate;
  delete combatant.escapeAvoidanceSide;
  runtime.lastEvent = combatant.setup.name + ': Taktik ' + tactic.toUpperCase();
}

// eslint-disable-next-line max-lines-per-function -- the service owns runtime setup and all live combat controls.
export function createStrategicCombatService(
  attackerSetup: StrategicCombatantSetup,
  defenderSetup: StrategicCombatantSetup,
  seed = hashSeed(attackerSetup.id + ':' + defenderSetup.id),
  arenaOptions?: StrategicCombatArenaOptions,
  checkpoint?: CareerStrategicCombatCheckpoint,
  sharedArenaPhysics = false,
  externalDefender?: MutableCombatant,
  externalAttacker?: MutableCombatant
): StrategicCombatService {
  const saved = checkpoint
    ? stageCareerStrategicCombat(checkpoint, attackerSetup, defenderSetup)
    : null;
  const runtime = createStrategicCombatRuntime(
    attackerSetup,
    defenderSetup,
    saved?.seed ?? seed,
    arenaOptions,
    externalDefender,
    externalAttacker
  );
  if (saved) {
    for (let call = 0; call < saved.randomCalls; call += 1) runtime.random();
    const stored = saved.runtime as unknown as Record<string, unknown> & {
      attacker: Record<string, unknown>;
      defender: Record<string, unknown>;
    };
    const { attacker: storedAttacker, defender: storedDefender, ...state } = stored;
    Object.assign(runtime, state);
    const attackerState = { ...storedAttacker };
    const defenderState = { ...storedDefender };
    normalizeStoredCombatant(attackerState, runtime.attacker);
    normalizeStoredCombatant(defenderState, runtime.defender);
    Object.assign(runtime.attacker, attackerState);
    Object.assign(runtime.defender, defenderState);
  }
  if (!saved && !externalDefender && !externalAttacker) {
    initializeStrategicCombatLog(runtime, attackerSetup, defenderSetup, seed);
  }
  if (externalAttacker && !saved) resetCombatManeuverPlan(runtime.attacker, runtime.elapsedSeconds);
  else if (externalDefender || externalAttacker) runtime.attacker.nextStrategyReviewAt = 0;
  let bystanders: readonly StrategicCombatBystander[] = [];
  let fleetDrivenSide: StrategicCombatSide | undefined =
    externalDefender || externalAttacker ? 'attacker' : undefined;
  const advance: StrategicCombatService['advance'] = (dt, contacts) => {
    tickStrategicCombat(runtime, dt, bystanders, sharedArenaPhysics, fleetDrivenSide, contacts);
    // FleetCombat owns its timed boarding resolution; standalone AI duels use
    // the same crew outcome immediately instead of declaring the hook owner victor.
    if (
      !sharedArenaPhysics &&
      runtime.boardingInitiator &&
      runtime.attacker.setup.aiControlled &&
      runtime.defender.setup.aiControlled
    )
      settleNpcBoarding(runtime, false);
  };
  const getStatus = () => ({
    winner: runtime.winner,
    outcomeReason: runtime.outcomeReason ?? null,
    boardingInitiator: runtime.boardingInitiator,
    attackerId: runtime.attacker.setup.id,
    defenderId: runtime.defender.setup.id,
  });
  return {
    exportCareerState: () => captureCareerStrategicCombat(runtime),
    advanceOrdnance: (frame) => advancePendingOrdnance(runtime, frame),
    getParallelActor: (side) => runtimeCombatant(runtime, side),
    retargetParallelSurvivor(side, opponent, orphaned = false) {
      if (!sharedArenaPhysics) return false;
      const continued = retargetNativeFleetSurvivor(runtime, side, opponent, orphaned);
      if (continued) fleetDrivenSide = side;
      return continued;
    },
    redirectParallelSupport(opponent) {
      if (!sharedArenaPhysics || !fleetDrivenSide) return false;
      return redirectNativeFleetTarget(runtime, fleetDrivenSide, opponent);
    },
    redirectParallelActor(side, opponent) {
      if (!sharedArenaPhysics) return false;
      const redirected = redirectNativeFleetTarget(runtime, side, opponent);
      if (redirected) fleetDrivenSide = side;
      return redirected;
    },
    setParallelDriver(side) {
      if (!sharedArenaPhysics) return false;
      retainOrdnance(runtime);
      fleetDrivenSide = side;
      return true;
    },
    getSnapshot: () => runtimeSnapshot(runtime),
    fireWarningShot(side) {
      // A standalone warning begins in free flight, not in duel startup delay.
      if (runtime.elapsedSeconds === 0 && !runtime.projectiles.length && !runtime.beams.length)
        runtimeCombatant(runtime, side).cooldowns.fill(0);
      return launchRuntimeWarningShot(runtime, side);
    },
    advanceWarningShot(seconds) {
      const dt = boundedSimulationStep(seconds, COMBAT_STEP_SECONDS);
      runtime.elapsedSeconds += dt;
      advanceWeaponCooldowns(runtime.attacker, dt);
      advanceRuntimeProjectiles(runtime, dt);
      advanceRuntimeBeams(runtime, dt);
    },
    getCombatLog: () => runtime.combatLog.map((entry) => ({ ...entry })),
    fireGrapple: (side) =>
      (!fleetDrivenSide || side === fleetDrivenSide) && tryFireGrapple(runtime, side),
    resumeAfterBoarding: () => resumeBoardedCombat(runtime),
    resolveNpcBoarding: (bothDestroyed) => settleNpcBoarding(runtime, bothDestroyed),
    setTactic: (side, tactic) => setCombatTactic(runtime, side, tactic),
    surrender(side) {
      if (runtime.winner) return;
      const combatant = runtimeCombatant(runtime, side);
      runtime.winner = side === 'attacker' ? 'defender' : 'attacker';
      runtime.outcomeReason = 'surrender';
      runtime.lastEvent = combatant.setup.name + ' gibt das Gefecht auf';
      recordCombatLog(runtime, side, 'result', 'KAPITULATION · Hülle bleibt unverändert');
    },
    setBystanders: (ships) => {
      bystanders = ships;
    },
    getArena: () => runtime.arena,
    attachToFleet: (obstacles, asteroids) => {
      sharedArenaPhysics = true;
      Object.assign(runtime.arena, { obstacles, asteroids });
    },
    getStatus,
    advance,
    tick: (deltaSeconds) => {
      advance(deltaSeconds);
      return runtimeSnapshot(runtime);
    },
  };
}

function normalizeStoredCombatant(state: Record<string, unknown>, live: MutableCombatant): void {
  if (!state.velocity || typeof state.velocity !== 'object') {
    const heading = Number.isFinite(state.headingRadians)
      ? (state.headingRadians as number)
      : live.headingRadians;
    const speed = Number.isFinite(state.speed) ? (state.speed as number) : 0;
    state.velocity = velocityFromHeading(heading, speed);
  }
  delete state.speed;
}
