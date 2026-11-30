import type { SalvageSpacePanelOptions } from '../ui/salvage/salvage-space-panel-controls';
import type { SalvageSceneOptions } from './game-controller-salvage-types';

export function salvageCombatControlOptions(
  options: SalvageSceneOptions,
  refresh: () => void
): Pick<
  SalvageSpacePanelOptions,
  'getPlayerTargets' | 'onSelectTarget' | 'onCombatGrapple' | 'onCombatTactic'
> {
  return {
    ...(options.getPlayerTargets ? { getPlayerTargets: options.getPlayerTargets } : {}),
    onCombatGrapple() {
      options.onCombatGrapple?.();
      refresh();
    },
    onCombatTactic(tactic) {
      options.onCombatTactic?.(tactic);
      refresh();
    },
    onSelectTarget(targetId) {
      const selected = options.onSelectTarget?.(targetId) ?? false;
      if (selected) refresh();
      return selected;
    },
  };
}
