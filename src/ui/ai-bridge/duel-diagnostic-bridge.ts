import { createAiBridgeClient } from './bridge-client';
import { aiBridgeCatalog } from './catalog';
import { createCombatDiagnosticSession } from './combat-diagnostic-session';
import type { StrategicCombatService } from '../../systems/combat/strategic-combat-service-types';

/** Ordinary 1vs1 stays under its existing controls; only read access is offered. */
export function createDuelDiagnosticBridge(root: HTMLElement, combat: StrategicCombatService) {
  const diagnostics = createCombatDiagnosticSession(
    () => [
      { service: combat, side: 'attacker' },
      { service: combat, side: 'defender' },
    ],
    () => [combat],
    () => combat.getSnapshot().elapsedSeconds,
    () => bridge.isEnabled()
  );
  const bridge = createAiBridgeClient((job) => {
    if (job.kind === 'catalog') return aiBridgeCatalog();
    return {
      mode: 'duel',
      snapshot: combat.getSnapshot(),
      setups: ['attacker', 'defender'].map(
        (side) => combat.getParallelActor?.(side as 'attacker' | 'defender')?.setup
      ),
      diagnostics: diagnostics.read(job.kind === 'diagnostics'),
    };
  }, false);
  bridge.mount(root.querySelector<HTMLElement>('.strategic-combat-shell') ?? root, true);
  return { sample: diagnostics.sample, destroy: bridge.destroy };
}
