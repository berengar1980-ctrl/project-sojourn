import { combatFlightActor, syncAutopilotControl } from '../ui/flight/autopilot-control';
import { resolveShipRuntimeSetup } from '../systems/ships';
import { updateCombatShipAudio } from '../systems/audio/game-audio-service';
import { syncFieldTrafficImpulses } from '../systems/combat/field-combat-arena';
import { measurePerformance } from '../core/performance-diagnostics';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';
import {
  controllerLocalModel,
  controllerStarModel,
  controllerShipRuntimeOptions,
} from './game-controller-models';
import { fieldWorldFor } from './game-controller-field-world-bridge';
import { advanceCareerSalvageDrones } from './game-controller-salvage-drone-world';
import { tickPatrolLocal } from './game-controller-patrol-local';

// The simulation still runs every animation frame. The full-resolution canvas
// and sensor/market view-model need not be rebuilt 60+ times per second.
const STAR_MAP_MIN_FRAME_MS = 1000 / 20;
const LOCAL_MAP_MIN_FRAME_MS = 1000 / 24;
const COMBAT_MAP_MIN_FRAME_MS = 1000 / 30;
const lastStarMapUpdate = new WeakMap<ControllerRuntimeContext, number>();
const lastLocalUpdate = new WeakMap<ControllerRuntimeContext, number>();
const lastCombatUpdate = new WeakMap<ControllerRuntimeContext, number>();

function shouldUpdate(
  previous: WeakMap<ControllerRuntimeContext, number>,
  context: ControllerRuntimeContext,
  interval: number
): boolean {
  const now = performance.now();
  if (now - (previous.get(context) ?? -Infinity) < interval) return false;
  previous.set(context, now);
  return true;
}

function updateCombatEngineAudio(context: ControllerRuntimeContext): void {
  updateCombatShipAudio(
    context.audio,
    context.state.activeShip.sprite.hardpoints,
    context.engagements.activePlayerCombat()?.getSnapshot(),
    performance.now() / 1000
  );
}

export function syncFieldAutopilot(context: ControllerRuntimeContext): void {
  const { state } = context;
  const field = state.mode === 'local-space' || state.mode === 'salvage-space';
  if (!field) return syncAutopilotControl(context.root, undefined);
  if (state.embeddedCombat) {
    const combat = context.engagements.activePlayerCombat();
    const ship =
      combat && combat.getStatus().winner === null ? combatFlightActor(combat) : undefined;
    return syncAutopilotControl(context.root, ship);
  }
  const ship =
    state.mode === 'local-space'
      ? state.localSpace?.getShipState?.()
      : state.salvageScene?.getPlayerShip?.();
  syncAutopilotControl(context.root, ship);
}

/** Presentation tick: the campaign engine never owns or mutates these scene services. */
export function tickControllerScene(context: ControllerRuntimeContext, deltaSeconds: number): void {
  syncFieldAutopilot(context);
  const { state } = context;
  measurePerformance('sim.salvage-world', () =>
    advanceCareerSalvageDrones(context, deltaSeconds, fieldWorldFor(context))
  );
  if (state.mode === 'combat') {
    updateCombatEngineAudio(context);
    if (shouldUpdate(lastCombatUpdate, context, COMBAT_MAP_MIN_FRAME_MS))
      measurePerformance('scene.combat.update', () => state.combatPanel?.update());
    return;
  }
  if (state.mode === 'star-map') {
    context.audio.setEngineThrust(context.navigation.getSnapshot().isTravelling ? 1 : 0);
    if (shouldUpdate(lastStarMapUpdate, context, STAR_MAP_MIN_FRAME_MS))
      measurePerformance('scene.star.update', () => {
        const model = measurePerformance('scene.star.model', () => controllerStarModel(context));
        measurePerformance('scene.star.panel', () => state.panels.star?.update(model));
      });
    return;
  }
  if (state.mode === 'salvage-space') {
    measurePerformance('scene.salvage.tick', () => state.salvageScene?.tick(deltaSeconds));
    const condition = state.salvageScene?.getCombatCondition();
    if (condition && state.embeddedCombat !== 'salvage-space') {
      const maximum = resolveShipRuntimeSetup(
        state.activeShip,
        controllerShipRuntimeOptions(context, state.activeShip)
      ).hullMaxHp;
      context.shipOperations.recordHull(
        state.activeShip,
        condition.hullHp,
        maximum,
        condition.hullScars
      );
    }
    return;
  }
  if (state.mode !== 'local-space' || !state.localSpace) {
    context.audio.clearPlayerRcs();
    return;
  }
  if (state.embeddedCombat === 'local-space') {
    updateCombatEngineAudio(context);
    // Keep non-navigation local systems alive; the duel owns ship and asteroid motion.
    measurePerformance('scene.local.combat-environment', () =>
      state.localSpace!.tickCombatEnvironment(deltaSeconds)
    );
  } else {
    const field = state.localSpace.getSnapshot().instance;
    const engagement = context.engagements.fieldCombat?.(field.sourceLocationId, field.seed);
    measurePerformance('scene.local.physics', () =>
      state.localSpace!.tick(deltaSeconds, Boolean(engagement))
    );
    if (engagement) syncFieldTrafficImpulses(field.asteroids, engagement.arena);
    tickPatrolLocal(context, deltaSeconds);
    const localSnapshot = state.localSpace.getSnapshot();
    context.shipOperations.recordHull(
      state.activeShip,
      localSnapshot.hull.currentHp,
      localSnapshot.hull.maxHp,
      localSnapshot.hull.scars
    );
    context.audio.updatePlayerRcs(
      state.activeShip.sprite.hardpoints,
      localSnapshot.instance.ship,
      performance.now() / 1000
    );
  }
  if (shouldUpdate(lastLocalUpdate, context, LOCAL_MAP_MIN_FRAME_MS))
    measurePerformance('scene.local.update', () => {
      const model = measurePerformance('scene.local.model', () => controllerLocalModel(context));
      measurePerformance('scene.local.panel', () => state.panels.local?.update(model));
    });
}

/** Refresh only the visible scene while the simulation clock is stopped. */
export function refreshPausedControllerScene(context: ControllerRuntimeContext): void {
  syncFieldAutopilot(context);
  const { state } = context;
  context.audio.clearPlayerRcs();
  if (state.mode === 'combat') {
    if (shouldUpdate(lastCombatUpdate, context, COMBAT_MAP_MIN_FRAME_MS))
      measurePerformance('scene.combat.update', () => state.combatPanel?.update());
    return;
  }
  if (state.mode === 'star-map') {
    if (shouldUpdate(lastStarMapUpdate, context, STAR_MAP_MIN_FRAME_MS))
      measurePerformance('scene.star.update', () => {
        const model = measurePerformance('scene.star.model', () => controllerStarModel(context));
        measurePerformance('scene.star.panel', () => state.panels.star?.update(model));
      });
    return;
  }
  if (state.mode === 'salvage-space') {
    state.salvageScene?.refresh();
    return;
  }
  if (state.mode === 'local-space' && state.localSpace) {
    if (shouldUpdate(lastLocalUpdate, context, LOCAL_MAP_MIN_FRAME_MS))
      measurePerformance('scene.local.update', () => {
        const model = measurePerformance('scene.local.model', () => controllerLocalModel(context));
        measurePerformance('scene.local.panel', () => state.panels.local?.update(model));
      });
  }
}
