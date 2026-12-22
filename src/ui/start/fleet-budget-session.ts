import { advanceCombatFrame } from '../../core/simulation-step';
import { teamFleetStartPositions } from '../../systems/combat/combat-field-spawns';
import {
  createParallelNativeDuels,
  fleetSpectatorView,
} from '../../systems/combat/parallel-native-duels';
import { createDuelArena, type DuelMapKind } from '../../systems/combat/duel-arena-presets';
import { createFleetNativeCombatPanel } from '../combat/fleet-native-combat-panel';
import type { NativeDuelShip } from '../../systems/combat/native-fleet-ship-types';
import {
  createGameAudioService,
  updateCombatShipAudio,
} from '../../systems/audio/game-audio-service';
import { getShipDefinition } from '../../systems/ships';
import { createCombatDiagnosticSession } from '../ai-bridge/combat-diagnostic-session';
import { createSettingsMenu } from '../settings/settings-menu';
import type { FleetPlanTag } from './fleet-ai-planning';

/** Same native fleet simulation and renderer as campaign battles; no alternate tactical AI. */
export function launchBudgetFleet(
  root: HTMLElement,
  roster: readonly NativeDuelShip[],
  map: DuelMapKind,
  onReturn: () => void,
  onBack: () => void,
  options: { seed: number | null; diagnosticsEnabled: () => boolean; aiPlan?: FleetPlanTag }
) {
  const seed = options.seed ?? Math.floor(Math.random() * 0x7fffffff);
  const arena = createDuelArena(map, seed);
  const fleet = createParallelNativeDuels(teamFleetStartPositions(arena, roster), arena, seed);
  const combat = fleet.duels[0]!;
  const audio = createGameAudioService();
  const settings = createSettingsMenu(audio, onBack);
  const panel = createFleetNativeCombatPanel({
    audio: audio.combat,
    root,
    combat,
    fleet: () => fleet.getSnapshot(),
    isComplete: () => fleet.isFinished(),
    spectator: true,
    encounterName: 'Fleet Combat',
    onReturn,
  });
  const diagnostic = createCombatDiagnosticSession(
    () =>
      fleet.fieldActors().flatMap((actor) => {
        const owner = fleet.getCombatOwner(actor.setup.id);
        return owner ? [owner] : [];
      }),
    () => [...fleet.duels, ...fleet.supporters],
    () => fleet.getSnapshot().elapsedSeconds,
    options.diagnosticsEnabled
  );
  let active = true;
  let paused = false;
  let previous = performance.now();
  let frame = 0;
  const onPause = (event: Event): void => {
    paused = (event as CustomEvent<{ paused: boolean }>).detail.paused;
  };
  window.addEventListener('sojourn:simulation-pause-change', onPause);
  const tick = (now: number): void => {
    if (!active) return;
    if (!paused)
      advanceCombatFrame((now - previous) / 1000, (dt) => {
        if (!fleet.isFinished()) fleet.advance(dt);
      });
    previous = now;
    const frameState = fleet.getSnapshot();
    const snapshot = fleetSpectatorView(frameState).focus;
    const hardpoints = getShipDefinition(snapshot.attacker.shipId)?.sprite.hardpoints;
    updateCombatShipAudio(
      audio,
      hardpoints,
      paused || fleet.isFinished() ? null : snapshot,
      now / 1000
    );
    panel.update(frameState.duels[0]);
    diagnostic.sample();
    if (active) frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return {
    read(full: boolean) {
      return {
        seed,
        map,
        ...(options.aiPlan ? { aiPlan: options.aiPlan } : {}),
        paused,
        roster,
        fleet: fleet.getSnapshot(),
        ...(options.aiPlan && fleet.isFinished()
          ? {
              finalActors: fleet.fieldActors().map((actor) => ({
                id: actor.setup.id,
                hullHp: actor.hullHp,
                shieldHp: actor.shieldHp,
                weapons: actor.weaponTelemetry.map((item) => ({ ...item })),
              })),
            }
          : {}),
        diagnostics: diagnostic.read(full),
      };
    },
    setPaused(value: boolean) {
      paused = value;
    },
    destroy() {
      if (!active) return;
      active = false;
      cancelAnimationFrame(frame);
      window.removeEventListener('sojourn:simulation-pause-change', onPause);
      panel.destroy();
      settings.destroy();
      audio.destroy();
    },
  };
}
