import type { SalvageField } from '../core/salvage-types';
import type { WorldPoint } from '../core/world-types';
import type { AsteroidSecurityDrone } from '../systems/operations/asteroid-security-drone';
import type { ClaimTheftEvidence } from '../systems/operations/sector-legal-registry';
import { droneSeesTarget } from '../systems/operations/asteroid-security-drone';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';
import { dispatchPatrolToReport } from './game-controller-law-enforcement';
import { handleNpcClaimFine } from './game-controller-legal-ledger';
import { offerLegalDemand } from './game-controller-legal-decisions';
import { salvageDroneCanSee, salvageDroneObstacleAsteroids } from './game-controller-salvage-drone';
import { salvageFieldCombatArena } from '../systems/combat/field-combat-arena';
import { liveFieldShips } from './game-controller-field-traffic';
import { fieldBattleMotion } from './game-controller-field-combat-pose';
import { claimOwnerScanRadius } from './game-controller-claim-sensors';

const scanElapsed = new WeakMap<SalvageField, number>();

function fieldKey(field: SalvageField): string {
  return JSON.stringify(['wreck', field.id, field.seed]);
}

function currentHullId(context: ControllerRuntimeContext, intruderId: string): string | null {
  if (intruderId === 'player') return context.state.activeShip.id;
  const npc = context.economy.sectorNpcs.npcs.find((entry) => entry.id === intruderId);
  return npc ? npc.shipId + ':' + npc.id : null;
}

/** Record actual recovery even when the thief is hidden from every witness. */
export function reportUnauthorizedWreckSalvage(
  context: ControllerRuntimeContext,
  field: SalvageField,
  wreckId: string,
  intruderId: string,
  value: number,
  position: WorldPoint,
  ownerPosition: WorldPoint | undefined,
  drone: AsteroidSecurityDrone
): void {
  const { economy } = context;
  const claim = economy.wreckClaims.claim(field.id, wreckId, economy.situations.currentDay);
  if (!claim || claim.ownerId === intruderId || !Number.isFinite(value) || value <= 0) return;
  const shipId = currentHullId(context, intruderId);
  if (!shipId) return;
  const legal = economy.legal;
  const key = fieldKey(field);
  legal.recordClaimTheftEvidence(key, wreckId, shipId, claim.ownerId, value);
  for (const evidence of legal.pendingClaimThefts(key)) {
    if (evidence.targetId !== wreckId || evidence.shipId !== shipId) continue;
    if (evidence.creditorId !== claim.ownerId) continue;
    confirmVisibleWreckTheft(context, field, evidence, position, ownerPosition, drone);
  }
}

/** A later physical encounter can confirm older evidence without another recovery. */
export function scanPendingWreckThefts(
  context: ControllerRuntimeContext,
  field: SalvageField,
  drone: AsteroidSecurityDrone,
  seconds: number
): void {
  if (!Number.isFinite(seconds) || seconds <= 0) return;
  const elapsed = (scanElapsed.get(field) ?? 0) + seconds;
  scanElapsed.set(field, elapsed % 1);
  if (elapsed < 1) return;
  const legal = context.economy.legal;
  const pending = legal.pendingClaimThefts(fieldKey(field));
  if (!pending.length) return;
  const ships = liveFieldShips(field);
  for (const evidence of pending) {
    const intruderId = legal.registration(evidence.shipId)?.ownerId;
    if (!intruderId || currentHullId(context, intruderId) !== evidence.shipId) continue;
    const intruder = ships.find((ship) => ship.id === intruderId);
    if (!intruder) continue;
    const owner = ships.find((ship) => ship.id === evidence.creditorId);
    const position = intruder.pose.position;
    const ownerPosition = owner?.pose.position;
    confirmVisibleWreckTheft(context, field, evidence, position, ownerPosition, drone);
  }
}

function confirmVisibleWreckTheft(
  context: ControllerRuntimeContext,
  field: SalvageField,
  evidence: ClaimTheftEvidence,
  position: WorldPoint,
  ownerPosition: WorldPoint | undefined,
  drone: AsteroidSecurityDrone
): void {
  const { economy } = context;
  const legal = economy.legal;
  const intruderId = legal.registration(evidence.shipId)?.ownerId;
  if (!intruderId) return;
  const droneSees = salvageDroneCanSee(drone, field, position);
  const range = ownerPosition ? claimOwnerScanRadius(context, evidence.creditorId) : 0;
  const rocks = salvageDroneObstacleAsteroids(field);
  const ownerHasSensor = ownerPosition !== undefined && range > 0;
  const ownerSees = ownerHasSensor && droneSeesTarget(ownerPosition, position, rocks, range);
  if (!droneSees && !ownerSees) return;
  const day = economy.situations.currentDay;
  const previouslyWanted = legal.isWanted(evidence.shipId);
  const offense = 'Unbefugte Wrackbergung';
  const charge = legal.confirmClaimTheftEvidence(evidence.incidentId, offense, day);
  if (!charge) return;
  const targetName = evidence.targetId.toUpperCase();
  context.systemLog.write('KONZESSION > UNBEFUGTE BERGUNG ERKANNT: ' + targetName);
  const dispatch = () => dispatchPatrolToReport(context, field.sourceLocationId, null);
  const droneId = droneSees ? 'security-drone:' + field.sourceLocationId : null;
  const npcOwnerSees = ownerSees && evidence.creditorId !== 'player';
  const defenderId = npcOwnerSees ? evidence.creditorId : droneId;
  if (intruderId !== 'player') {
    if (!previouslyWanted) {
      handleNpcClaimFine(context, field.sourceLocationId, evidence.shipId, day, dispatch);
    }
    if (defenderId && legal.isWanted(evidence.shipId)) {
      enforceNpcWreckClaim(context, field, defenderId, intruderId);
    }
    return;
  }
  if (previouslyWanted) return;
  offerLegalDemand(context, evidence.shipId, 'KONZESSIONSVERSTOSS / WRACKBERGUNG', () => {
    const report = legal.reportSighting(evidence.shipId, field.sourceLocationId, day, 'distress');
    if (report) dispatch();
    if (defenderId) enforcePlayerWreckClaim(context, field, defenderId);
  });
}

function enforceNpcWreckClaim(
  context: ControllerRuntimeContext,
  field: SalvageField,
  defenderId: string,
  intruderId: string
): void {
  const ships = liveFieldShips(field);
  const defender = ships.find((ship) => ship.id === defenderId);
  const intruder = ships.find((ship) => ship.id === intruderId);
  if (!defender || !intruder || defender.fixed || intruder.fixed) return;
  const recovering = context.economy.sectorNpcs.npcs.some((npc) => {
    const involved = npc.id === defenderId || npc.id === intruderId;
    return involved && (npc.combatRecoverySeconds ?? 0) > 0;
  });
  if (recovering) return;
  const arena = {
    ...salvageFieldCombatArena(field),
    attackerPosition: { ...defender.pose.position },
    defenderPosition: { ...intruder.pose.position },
    attackerHeadingRadians: defender.pose.headingRadians,
    defenderHeadingRadians: intruder.pose.headingRadians,
    attackerVelocity: { ...defender.pose.velocity },
    defenderVelocity: { ...intruder.pose.velocity },
  };
  if (context.engagements.engageNpcsInArena(defenderId, intruderId, arena)) {
    context.systemLog.write('KONZESSION > NPC-GEFECHT IM WRACKFELD');
  }
}

function enforcePlayerWreckClaim(
  context: ControllerRuntimeContext,
  field: SalvageField,
  defenderId: string
): void {
  const defender = context.economy.sectorNpcs.npcs.find((entry) => entry.id === defenderId);
  const activeScene = context.state.salvageScene;
  if (!defender || defender.hullHp <= 0 || !activeScene) return;
  if (activeScene.getField() !== field || context.engagements.activePlayerCombat()) return;
  const ships = liveFieldShips(field);
  const body = ships.find((ship) => ship.id === 'player');
  const target = ships.find((ship) => ship.id === defenderId);
  if (!body || !target || target.fixed) return;
  const arena = {
    ...salvageFieldCombatArena(field),
    attackerPosition: { ...body.pose.position },
    defenderPosition: { ...target.pose.position },
    ...fieldBattleMotion(context, field.sourceLocationId, 'player', defenderId),
  };
  if (context.engagements.engageNpcInArena(defenderId, arena, false)) {
    context.state.embeddedCombat = 'salvage-space';
    context.systemLog.write('KONZESSION > GEWALTSAME DURCHSETZUNG');
  }
}
