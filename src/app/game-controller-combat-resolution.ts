import { isStationedDrone } from '../systems/npcs/npc-combat-ai';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';
import type { SalvageField } from '../core/salvage-types';
import type { ManeuveringShipControls } from '../core/physical-ship-state';
import type { StrategicCombatSnapshot } from '../systems/combat/strategic-combat-types';
import { combatResultMessage } from '../systems/combat/combat-result-summary';
import { showCampaignCombatSummary } from '../ui/combat/campaign-combat-summary';
import { mountCombatScene } from './game-controller-combat-scene';
import { recordPlayerCombatHull } from './game-controller-ship-service';
import { recordCareerCombatWrecks } from './game-controller-combat-wrecks';
import { startCombatBoarding } from './game-controller-combat-boarding';
import { emitCampaignCombatEnded } from './game-controller-campaign-events';
import { resolvePatrolCombat } from './game-controller-patrol-local';

export interface CombatReturnScenes {
  starMap(): void;
  mining(reuseSeed: boolean, preserveField: boolean): void;
  salvage(reuseSeed: boolean, field?: SalvageField, combat?: StrategicCombatSnapshot): void;
}

function synchronizeLocalDefender(
  context: ControllerRuntimeContext,
  defender: {
    id: string;
    position: { x: number; y: number };
    headingRadians: number;
    velocity: { x: number; y: number };
    hullHp: number;
  } & Partial<ManeuveringShipControls>
): void {
  if (isStationedDrone(defender.id)) {
    const locationId = defender.id.slice('security-drone:'.length);
    const drone = context.economy.securityDrones.get(locationId);
    if (drone) {
      drone.syncCombatPose(
        defender.position,
        defender.headingRadians,
        defender.velocity,
        defender.hullHp > 0,
        defender
      );
      if (defender.hullHp <= 0) {
        context.economy.legal.reportOffense(
          context.state.activeShip.id,
          'directorate',
          'Zerstörung einer Sicherheitsdrohne',
          12000,
          context.economy.situations.currentDay
        );
        context.systemLog.write(
          'DIREKTORUM > SICHERHEITSDROHNE ZERSTOERT · SCHWERE STRAFTAT REGISTRIERT'
        );
      }
    }
    return;
  }
  const localId = context.state.localSpace?.getSnapshot().instance.sourceLocationId;
  if (
    localId &&
    context.economy.localPirates
      .get(localId)
      ?.snapshot(context.economy.sectorNpcs.npcs)
      .some((ship) => ship.npcId === defender.id)
  ) {
    context.economy.localPirates
      .get(localId)
      ?.syncCombatPose(
        defender.id,
        defender.position,
        defender.headingRadians,
        defender.velocity,
        defender
      );
    return;
  }
  context.state.localNpcMining?.syncCombatPose(
    defender.id,
    defender.position,
    defender.headingRadians,
    defender.velocity,
    defender
  );
}
const combatExplosionStart = new WeakMap<ControllerRuntimeContext, number>();

/** Hold the native fight snapshot on screen until the explosion has played. */
function explosionStillVisible(
  context: ControllerRuntimeContext,
  snapshot: StrategicCombatSnapshot
): boolean {
  if (snapshot.attacker.hullHp > 0 && snapshot.defender.hullHp > 0) return false;
  const now = performance.now();
  const start = combatExplosionStart.get(context);
  if (start === undefined) {
    combatExplosionStart.set(context, now);
    return true;
  }
  if (now - start < 2200) return true;
  combatExplosionStart.delete(context);
  return false;
}

function syncLocalPlayerCombatReturn(
  context: ControllerRuntimeContext,
  snapshot: StrategicCombatSnapshot
): void {
  context.state.localSpace?.syncCombatPose(
    snapshot.attacker.position,
    snapshot.attacker.headingRadians,
    snapshot.attacker.velocity,
    snapshot.attacker,
    {
      shieldHp: snapshot.attacker.shieldHp,
      hullHp: snapshot.attacker.hullHp,
      ...(snapshot.attacker.hullScars ? { hullScars: snapshot.attacker.hullScars } : {}),
    }
  );
}

function startEmbeddedBoarding(
  context: ControllerRuntimeContext,
  snapshot: StrategicCombatSnapshot,
  scenes: CombatReturnScenes
): void {
  const { state } = context;
  const origin = state.embeddedCombat;
  const preservedSalvageField =
    origin === 'salvage-space' ? state.salvageScene?.getField() : undefined;
  if (origin === 'local-space') {
    syncLocalPlayerCombatReturn(context, snapshot);
    synchronizeLocalDefender(context, snapshot.defender);
  }
  startCombatBoarding(
    context,
    snapshot,
    (boardingOutcome) => {
      if (context.finishFieldExercise && boardingOutcome === 'enemy_win')
        return context.finishFieldExercise();
      if (boardingOutcome === 'enemy_win') return scenes.starMap();
      if (origin === 'local-space') scenes.mining(true, true);
      else if (origin === 'salvage-space') scenes.salvage(true, preservedSalvageField, snapshot);
      else scenes.starMap();
    },
    () => {
      if (origin === 'local-space') scenes.mining(true, true);
      else if (origin === 'salvage-space') scenes.salvage(true, preservedSalvageField, snapshot);
      else return mountCombatScene(context, context.finishFieldExercise ?? scenes.starMap);
      if (state.mode === origin) state.embeddedCombat = origin;
    }
  );
}

function awaitEmbeddedCombatResult(
  context: ControllerRuntimeContext,
  snapshot: StrategicCombatSnapshot
): boolean {
  return (
    !snapshot.boardingInitiator &&
    (context.engagements.activePlayerFleet?.()?.getSnapshot().finished === false ||
      explosionStillVisible(context, snapshot))
  );
}

function restoreSurvivingDrone(
  context: ControllerRuntimeContext,
  snapshot: StrategicCombatSnapshot
) {
  if (snapshot.defender.id.startsWith('security-drone:') && snapshot.defender.hullHp > 0) {
    const securityNpc = context.economy.sectorNpcs.npcs.find(
      (npc) => npc.id === snapshot.defender.id
    );
    if (securityNpc) {
      securityNpc.locationId =
        securityNpc.workLocationId ?? snapshot.defender.id.slice('security-drone:'.length);
      delete securityNpc.travel;
      delete securityNpc.combatMovement;
      securityNpc.activityId = 'patrol';
      securityNpc.activity = 'Lokale Konzessionsüberwachung';
    }
  }
}
export function resolveControllerCombat(
  context: ControllerRuntimeContext,
  scenes: CombatReturnScenes
): void {
  const { state } = context;
  const activeCombat = context.engagements.activePlayerCombat();
  if (
    activeCombat &&
    state.mode !== 'combat' &&
    state.mode !== 'boarding' &&
    state.embeddedCombat === null
  ) {
    mountCombatScene(context, context.finishFieldExercise ?? scenes.starMap);
  }
  if (!activeCombat?.getSnapshot().winner || state.embeddedCombat === null) return;
  const snapshot = activeCombat.getSnapshot();
  if (awaitEmbeddedCombatResult(context, snapshot)) return;
  recordPlayerCombatHull(context, snapshot);
  if (snapshot.boardingInitiator) return startEmbeddedBoarding(context, snapshot, scenes);
  context.systemLog.write(combatResultMessage(snapshot));
  context.systemLog.write('COMBAT > ' + snapshot.lastEvent.toUpperCase());
  const originLocationId =
    state.embeddedCombat === 'local-space'
      ? state.localSpace?.getSnapshot().instance.sourceLocationId
      : state.salvageScene?.getField().sourceLocationId;
  if (state.embeddedCombat === 'local-space') {
    syncLocalPlayerCombatReturn(context, snapshot);
    if (!resolvePatrolCombat(context, snapshot))
      synchronizeLocalDefender(context, snapshot.defender);
  } else {
    state.salvageScene?.finishCombat(snapshot);
  }
  // NPC fleet actors already publish their destruction at the native hull boundary.
  const losses = context.engagements.activePlayerFleet?.()
    ? [snapshot.attacker].filter((ship) => ship.id === 'player')
    : [snapshot.attacker, snapshot.defender];
  recordCareerCombatWrecks(context, snapshot, originLocationId ?? null, losses);
  emitCampaignCombatEnded(context.campaignEvents, snapshot);
  context.engagements.finishPlayerCombat();
  restoreSurvivingDrone(context, snapshot);
  state.embeddedCombat = null;
  presentCombatResult(context, snapshot, scenes);
}

function presentCombatResult(
  context: ControllerRuntimeContext,
  snapshot: StrategicCombatSnapshot,
  scenes: CombatReturnScenes
): void {
  const { state } = context;
  // A field exercise is a continuous scenario, not a single campaign duel.
  // Only loss of the player ends it automatically; later waves remain scheduled.
  if (context.finishFieldExercise && snapshot.attacker.hullHp > 0) {
    state.combatReengageSeconds = 0;
    state.combatResultPending = false;
    return;
  }
  state.combatResultPending = true;
  showCampaignCombatSummary(context.root, snapshot, () => {
    // Resolve the previous encounter before any further simulation frame.
    state.combatReengageSeconds = 8;
    state.combatResultPending = false;
    if (context.finishFieldExercise) return context.finishFieldExercise();
    if (snapshot.attacker.hullHp <= 0) scenes.starMap();
  });
}
