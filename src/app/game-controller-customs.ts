import type { ShipDefinition } from '../core/ship-types';
import {
  customsSecurityStrength,
  type CustomsInspection,
} from '../systems/economy/smuggling-types';
import { isSecurityDrone } from '../core/security-drone';
import { narrowsSector } from '../data/maps/narrows-sector';
import { sectorPortByLocationId, sectorPorts } from '../data/ports/sector-ports';
import {
  createCustomsInspectionPanel,
  type CustomsInspectionPanel,
} from '../ui/customs/customs-inspection-panel';
import { resolveShipRuntimeSetup } from '../systems/ships';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';
import { offerLegalDemand, hasPendingLegalDemand } from './game-controller-legal-decisions';

const patrolChecks = new WeakMap<
  ControllerRuntimeContext,
  { seconds: number; travelling: boolean; checked: Set<string> }
>();
const activePanels = new WeakMap<ControllerRuntimeContext, CustomsInspectionPanel>();

function normalCapacity(context: ControllerRuntimeContext): number {
  const ship = context.state.activeShip;
  return resolveShipRuntimeSetup(ship, {
    ...context.crew.runtimeOptions(ship),
    installed: context.loadouts.get(ship),
  }).cargoCapacityTons;
}
function startCustomsPursuit(
  context: ControllerRuntimeContext,
  inspection: CustomsInspection,
  resume = false
): boolean {
  if (!inspection.patrolId) return false;
  return context.engagements.pursueCustomsPlayer(
    inspection.patrolId,
    (outcome) => {
      const action =
        outcome === 'caught' ? 'capture' : outcome === 'escaped' ? 'escape' : 'interrupt';
      context.economy.smuggling.decide(
        action,
        context.state.activeShip.id,
        normalCapacity(context)
      );
    },
    inspection.chaseProgress,
    resume
  );
}
export function initializeCustoms(context: ControllerRuntimeContext): void {
  const smuggling = context.economy.smuggling;
  smuggling.bindPlayerPursuit((inspection) => startCustomsPursuit(context, inspection));
  smuggling.bindPlayerResistance((inspection) =>
    Boolean(inspection.patrolId && context.engagements.engageNpcNow(inspection.patrolId))
  );
  const inspection = smuggling.state.inspection;
  if (inspection?.stage === 'pursuit' && !startCustomsPursuit(context, inspection, true)) {
    smuggling.decide('interrupt', context.state.activeShip.id, normalCapacity(context));
  } else if (inspection?.stage === 'combat' && !context.engagements.activePlayerCombat()) {
    smuggling.decide('interrupt', context.state.activeShip.id, normalCapacity(context));
  }
}
export function completeCustomsCombat(
  context: ControllerRuntimeContext,
  enemyId: string,
  captured: boolean
): void {
  const smuggling = context.economy.smuggling;
  const inspection = smuggling.state.inspection;
  if (inspection?.stage !== 'combat' || inspection.patrolId !== enemyId) return;
  smuggling.decide(
    captured ? 'capture' : 'escape',
    context.state.activeShip.id,
    normalCapacity(context)
  );
}
function showInspection(context: ControllerRuntimeContext): void {
  activePanels.get(context)?.destroy();
  const current = context.economy.smuggling.state.inspection;
  if (!current) return;
  context.systemLog.write(
    current.source === 'harbor'
      ? 'ZOLL > HAFENKONTROLLE ANGEORDNET'
      : 'FLOTTENPATROUILLE > FRACHTKONTROLLE ANGEORDNET'
  );
  const panel = createCustomsInspectionPanel(
    context.root,
    context.economy.smuggling,
    context.state.activeShip.id,
    normalCapacity(context),
    (outcome) => {
      activePanels.delete(context);
      context.systemLog.write('ZOLL > ' + (outcome ?? 'FREIGABE').toUpperCase());
    }
  );
  activePanels.set(context, panel);
}
export function canSwitchSmugglingShip(
  context: ControllerRuntimeContext,
  nextShip: ShipDefinition
): boolean {
  if (context.economy.smuggling.hiddenUsed() > 0) {
    context.systemLog.write('SCHMUGGEL > VERDECKTEN FRACHTRAUM VOR SCHIFFSWECHSEL LEEREN');
    return false;
  }
  context.economy.smuggling.activateShip(nextShip.id);
  return true;
}

/** An imposed customs inspection freezes sector movement while the modal is open. */
export function tickCustoms(context: ControllerRuntimeContext): boolean {
  if (hasPendingLegalDemand(context)) return true;
  const inspection = context.economy.smuggling.state.inspection;
  if (!inspection || inspection.stage === 'pursuit' || inspection.stage === 'combat') return false;
  if (!activePanels.has(context)) showInspection(context);
  return true;
}

export function inspectDockArrival(context: ControllerRuntimeContext): void {
  if (context.world.inForeignSystem()) return;
  const locationId = context.navigation.getSnapshot().currentLocationId;
  if (!locationId || locationId === 'blackjaw-outpost' || locationId === 'gallows-anchor') return;
  const port = sectorPortByLocationId(locationId);
  if (!port || context.economy.smuggling.state.inspection) return;
  const chance = context.economy.smuggling.inspectionChance(
    'harbor',
    port.security,
    context.state.activeShip.id,
    locationId
  );
  if (Math.random() >= chance) return;
  const strength = customsSecurityStrength(port.security);
  if (context.economy.smuggling.startInspection('harbor', locationId, strength)) {
    showInspection(context);
  }
}

function handleWantedPatrol(
  context: ControllerRuntimeContext,
  patrol: { id: string; name: string }
): boolean {
  const shipId = context.state.activeShip.id;
  if (!context.economy.legal.isRecognizedWanted(shipId, Math.random() < 0.35)) return false;
  offerLegalDemand(context, shipId, 'DIREKTORUM-PATROUILLE ' + patrol.name, () => {
    context.systemLog.write('PATROUILLE > ZAHLUNG VERWEIGERT · GEFECHT ODER FLUCHT');
    context.engagements.engageNpcNow(patrol.id, false);
  });
  return true;
}

/** A patrol must physically encounter the travelling player; no omniscient inspection. */
function customsContactBlocked(context: ControllerRuntimeContext): boolean {
  return Boolean(
    context.world.inForeignSystem() ||
    context.economy.smuggling.state.inspection ||
    context.engagements.customsPlayerPursuitActive()
  );
}
export function inspectPatrolTravel(context: ControllerRuntimeContext, deltaSeconds: number): void {
  if (customsContactBlocked(context)) return;
  const nav = context.navigation.getSnapshot();
  let check = patrolChecks.get(context);
  if (!check) {
    check = { seconds: 0, travelling: false, checked: new Set() };
    patrolChecks.set(context, check);
  }
  if (!nav.isTravelling) {
    check.seconds = 0;
    check.travelling = false;
    check.checked.clear();
    return;
  }
  if (!check.travelling) {
    check.seconds = 0;
    check.checked.clear();
    check.travelling = true;
  }
  check.seconds += Math.max(0, deltaSeconds);
  if (check.seconds < 4) return;
  check.seconds = 0;
  const patrol = context.economy.sectorNpcs.npcs
    .filter(
      (npc) =>
        npc.job === 'patrol' &&
        !npc.pirate &&
        npc.hullHp > 0 &&
        !npc.combatMovement &&
        !isSecurityDrone(npc.id)
    )
    .filter((npc) => !check.checked.has(npc.id))
    .map((npc) => ({
      npc,
      distance: Math.hypot(
        context.economy.sectorNpcs.livePosition(npc).x - nav.currentPosition.x,
        context.economy.sectorNpcs.livePosition(npc).y - nav.currentPosition.y
      ),
    }))
    .filter((entry) => entry.distance <= 650)
    .sort((a, b) => a.distance - b.distance)[0];
  if (!patrol) return;
  check.checked.add(patrol.npc.id);
  if (handleWantedPatrol(context, patrol.npc)) return;
  const nearPort = [...sectorPorts]
    .map((port) => {
      const position = narrowsSector.locations.find(
        (entry) => entry.id === port.locationId
      )?.position;
      return {
        port,
        distance: position
          ? Math.hypot(position.x - nav.currentPosition.x, position.y - nav.currentPosition.y)
          : Infinity,
      };
    })
    .sort((a, b) => a.distance - b.distance)[0]?.port;
  const security = nearPort?.security ?? 'medium';
  const chance = context.economy.smuggling.inspectionChance(
    'patrol',
    security,
    context.state.activeShip.id,
    nearPort?.locationId ?? patrol.npc.locationId
  );
  if (Math.random() >= chance) return;
  const strength = security === 'high' ? 0.85 : security === 'medium' ? 0.7 : 0.5;
  if (
    context.economy.smuggling.startInspection(
      'patrol',
      nearPort?.locationId ?? patrol.npc.locationId,
      strength,
      patrol.npc.id
    )
  ) {
    showInspection(context);
  }
}
