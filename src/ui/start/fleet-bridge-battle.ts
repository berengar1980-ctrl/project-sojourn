import type { NativeDuelShip } from '../../systems/combat/native-fleet-ship-types';
import type { DuelMapKind } from '../../systems/combat/duel-arena-presets';
import { launchBudgetFleet } from './fleet-budget-session';
import type { FleetPlanTag } from './fleet-ai-planning';

export function createFleetBattleController(
  root: HTMLElement,
  onBack: () => void,
  enabled: () => boolean,
  onMounted: () => void,
  onReturned: () => void
) {
  let session: ReturnType<typeof launchBudgetFleet> | null = null;
  let lastBattle: ReturnType<ReturnType<typeof launchBudgetFleet>['read']> | null = null;
  function activeSession() {
    if (!session) throw new Error('No active combat');
    return session;
  }
  function returnToLobby(): void {
    const current = activeSession();
    if (enabled()) lastBattle = current.read(true);
    current.destroy();
    session = null;
    onReturned();
  }
  return {
    active: () => Boolean(session),
    launch(
      roster: readonly NativeDuelShip[],
      map: DuelMapKind,
      seed: number | null,
      aiPlan?: FleetPlanTag
    ) {
      if (session) throw new Error('Combat already active');
      lastBattle = null;
      session = launchBudgetFleet(root, roster, map, returnToLobby, onBack, {
        seed,
        ...(aiPlan ? { aiPlan } : {}),
        diagnosticsEnabled: enabled,
      });
      onMounted();
    },
    pause: () => activeSession().setPaused(true),
    resume: () => activeSession().setPaused(false),
    returnToLobby,
    read(full: boolean) {
      return {
        mode: session ? 'combat' : 'lobby',
        battle: session?.read(full) ?? null,
        ...(full && !session && lastBattle ? { lastBattle } : {}),
      };
    },
    destroy() {
      session?.destroy();
      session = null;
      lastBattle = null;
    },
  };
}
