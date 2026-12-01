import type { SalvageField } from '../core/salvage-types';
import type { WorldPoint } from '../core/world-types';
import type { AsteroidSecurityDrone } from '../systems/operations/asteroid-security-drone';
import { droneSeesTarget } from '../systems/operations/asteroid-security-drone';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';
import { dispatchPatrolToReport } from './game-controller-law-enforcement';
import { handleNpcClaimFine } from './game-controller-legal-ledger';
import { offerLegalDemand } from './game-controller-legal-decisions';
import { salvageDroneCanSee, salvageDroneObstacleAsteroids } from './game-controller-salvage-drone';
import { salvageFieldCombatArena } from '../systems/combat/field-combat-arena';

/** Only successfully transferred property may generate a claim theft charge. */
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
  const day = economy.situations.currentDay;
  const claim = economy.wreckClaims.claim(field.id, wreckId, day);
  if (!claim || claim.ownerId === intruderId || !Number.isFinite(value) || value <= 0) return;
  const droneSees = salvageDroneCanSee(drone, field, position);
  const ownerSees = Boolean(
    ownerPosition &&
    droneSeesTarget(ownerPosition, position, salvageDroneObstacleAsteroids(field), 650)
  );
  if (!droneSees && !ownerSees) return;
  const npc = economy.sectorNpcs.npcs.find((entry) => entry.id === intruderId);
  const shipId =
    intruderId === 'player' ? context.state.activeShip.id : npc && npc.shipId + ':' + npc.id;
  if (!shipId) return;
  const legal = economy.legal;
  const previouslyWanted = legal.isWanted(shipId);
  const charge = legal.reportClaimTheft(
    shipId,
    claim.ownerId,
    'Unbefugte Wrackbergung',
    value,
    day
  );
  if (!charge) return;
  context.systemLog.write('KONZESSION > UNBEFUGTE BERGUNG ERKANNT: ' + wreckId.toUpperCase());
  const dispatch = () => dispatchPatrolToReport(context, field.sourceLocationId, null);
  if (previouslyWanted) return;
  if (intruderId !== 'player') {
    handleNpcClaimFine(context, field.sourceLocationId, shipId, day, dispatch);
    return;
  }
  offerLegalDemand(context, shipId, 'KONZESSIONSVERSTOSS / WRACKBERGUNG', () => {
    const report = legal.reportSighting(shipId, field.sourceLocationId, day, 'distress');
    if (report) dispatch();
    if (droneSees && !drone.snapshot().operational) return;
    enforceWreckClaim(
      context,
      field,
      droneSees ? 'security-drone:' + field.sourceLocationId : claim.ownerId
    );
  });
}

function enforceWreckClaim(
  context: ControllerRuntimeContext,
  field: SalvageField,
  defenderId: string
): void {
  const defender = context.economy.sectorNpcs.npcs.find((entry) => entry.id === defenderId);
  const activeScene = context.state.salvageScene;
  if (!defender || defender.hullHp <= 0 || !activeScene) return;
  if (activeScene.getField() !== field) return;
  const body = activeScene.body('player');
  const target = activeScene.body(defenderId);
  if (!body || !target) return;
  if (
    context.engagements.engageNpcInArena(
      defenderId,
      {
        ...salvageFieldCombatArena(field),
        attackerPosition: body.position,
        defenderPosition: target.position,
        attackerHeadingRadians: body.headingRadians,
        defenderHeadingRadians: target.headingRadians,
      },
      false
    )
  ) {
    context.state.embeddedCombat = 'salvage-space';
    context.systemLog.write('KONZESSION > GEWALTSAME DURCHSETZUNG');
  }
}
