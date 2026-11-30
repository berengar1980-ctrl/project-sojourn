import type { SalvageSpacePanelOptions } from '../ui/salvage/salvage-space-panel-controls';
import type { SalvageSceneOptions } from './game-controller-salvage-types';

export function salvageCombatControlOptions(
  options: SalvageSceneOptions,
  refresh: () => void
): Pick<SalvageSpacePanelOptions, 'onCombatGrapple' | 'onCombatTactic'> {
  return {
    onCombatGrapple() {
      options.onCombatGrapple?.();
      refresh();
    },
    onCombatTactic(tactic) {
      options.onCombatTactic?.(tactic);
      refresh();
    },
  };
}
