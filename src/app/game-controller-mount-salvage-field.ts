import { replenishSalvageVisit } from './game-controller-field-debris-reset';
import { shipRoleSupports } from '../core/ship-types';
import type { SalvageField, SectorSalvageEvent } from '../core/salvage-types';
import type { StrategicCombatSnapshot } from '../systems/combat/strategic-combat-types';
import type { WorldPoint } from '../core/world-types';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';
import { fieldWorldFor, salvageCombatWreckSyncOptions } from './game-controller-field-world-bridge';
import { fieldWithCareerCombatWrecks } from './game-controller-combat-salvage-field';
import {
  controllerSalvageEventCallbacks,
  controllerSalvageExitAction,
  sectorEventLocation,
} from './game-controller-events';
import { salvageLocationById } from './game-controller-local-model';
import { createSalvageScene } from './game-controller-salvage';
import { salvageSecurityActions } from './game-controller-salvage-security-actions';
import { controllerShipRuntimeOptions, localSeed } from './game-controller-models';
import { currentPlayerHullHp } from './game-controller-ship-service';

export function mountControllerSalvageField(
  context: ControllerRuntimeContext,
  actions: {
    mountStarMap: () => void;
    mountSalvage: (field: SalvageField) => void;
    mountSwitcher: () => void;
  },
  currentLocationId: string | null,
  sectorEvent: SectorSalvageEvent | null,
  reuseSeed: boolean,
  preservedField?: SalvageField,
  finalCombat?: StrategicCombatSnapshot,
  playerStart?: WorldPoint
): void {
  const { state, economy } = context;
  const combatWrecks = currentLocationId
    ? fieldWorldFor(context).combatWrecks(currentLocationId)
    : [];
  const wreckLocation =
    shipRoleSupports(state.activeShip.role, 'salvage') && combatWrecks.length > 0
      ? context.economy.scenario.world.locations.find((entry) => entry.id === currentLocationId)
      : undefined;
  const location =
    salvageLocationById(currentLocationId, context.economy.scenario.world) ??
    wreckLocation ??
    sectorEventLocation(context, currentLocationId);
  if (!location) return actions.mountStarMap();
  state.mode = 'salvage-space';
  state.embeddedCombat = null;
  if (!reuseSeed || state.salvageSpaceSeed === 0)
    state.salvageSpaceSeed = localSeed((state.visitCounter += 1));
  const sceneSeed = economy.wreckClaims.seedFor(
    location.id,
    sectorEvent?.fieldSeed ?? state.salvageSpaceSeed
  );
  const sceneField = fieldWithCareerCombatWrecks(
    context,
    location,
    sceneSeed,
    preservedField,
    sectorEvent
  );
  replenishSalvageVisit(context, sceneField, reuseSeed, preservedField, sectorEvent);
  state.salvageScene = createSalvageScene({
    root: context.root,
    ship: state.activeShip,
    seed: sceneSeed,
    location,
    ...(sceneField ? { field: sceneField } : {}),
    ...(sectorEvent ? { sectorEvent } : {}),
    ...salvageCombatWreckSyncOptions(context),
    economy: economy.salvage,
    npcEconomy: economy.npcs,
    sectorNpcs: economy.sectorNpcs.npcs,
    wreckClaims: economy.wreckClaims,
    ...salvageSecurityActions(context, playerStart),
    getCurrentDay: () => economy.situations.currentDay,
    player: economy.trade.player,
    componentInventory: economy.components,
    runtimeOptions: controllerShipRuntimeOptions(context, state.activeShip),
    currentHullHp: currentPlayerHullHp(context),
    hullScars:
      context.shipOperations.snapshotAll().hulls.find((hull) => hull.shipId === state.activeShip.id)
        ?.hullScars ?? [],
    log: context.systemLog,
    audio: context.audio,
    selectedNpcId: state.selectedNpcId,
    onSelectNpc: (id) => (state.selectedNpcId = id),
    onAttackNpc: (id, arena, playerInitiated = true) => {
      state.selectedNpcId = id;
      if (context.engagements.engageNpcInArena(id, arena, playerInitiated)) {
        state.embeddedCombat = 'salvage-space';
        context.systemLog.write('COMBAT > GEFECHT IM WRACKFELD');
      }
    },
    getCombat: () =>
      state.embeddedCombat === 'salvage-space'
        ? (context.engagements.activePlayerCombat()?.getSnapshot() ?? null)
        : null,
    isCombatActive: () => state.embeddedCombat === 'salvage-space',
    onCombatGrapple: () => context.engagements.activePlayerCombat()?.fireGrapple('attacker'),
    onCombatTactic: (tactic) =>
      context.engagements.activePlayerCombat()?.setTactic('attacker', tactic),
    ...controllerSalvageEventCallbacks(context, {
      mountStarMap: () => actions.mountStarMap(),
      mountSalvage: (field) => actions.mountSalvage(field),
    }),
    onReturnToStarMap: controllerSalvageExitAction(context, () => actions.mountStarMap()),
  });
  if (finalCombat) state.salvageScene?.finishCombat(finalCombat);
  actions.mountSwitcher();
}
