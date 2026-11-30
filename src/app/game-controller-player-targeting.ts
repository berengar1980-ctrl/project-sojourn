import type { ControllerRuntimeContext } from './game-controller-runtime-types';

function controllerPlayerCombatTargets(
  context: ControllerRuntimeContext
): readonly { readonly id: string; readonly name: string }[] {
  const fleet = context.engagements.activePlayerFleet?.();
  return (
    fleet
      ?.hostileTargets('player')
      .map((id) => fleet.getActor(id))
      .filter((actor): actor is NonNullable<typeof actor> => actor !== null)
      .map((actor) => ({ id: actor.setup.id, name: actor.setup.name })) ?? []
  );
}

export function controllerPlayerTargetOptions(
  context: ControllerRuntimeContext,
  afterSelection?: () => void
) {
  return {
    getPlayerTargets: () => controllerPlayerCombatTargets(context),
    onSelectTarget(targetId: string): boolean {
      const selected =
        context.engagements.activePlayerFleet?.()?.selectPlayerTarget('player', targetId) ?? false;
      if (selected) afterSelection?.();
      return selected;
    },
  };
}
