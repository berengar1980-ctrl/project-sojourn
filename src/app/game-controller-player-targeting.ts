import type { ControllerRuntimeContext } from './game-controller-runtime-types';

export function controllerPlayerCombatTargets(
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

export function selectControllerPlayerCombatTarget(
  context: ControllerRuntimeContext,
  targetId: string
): boolean {
  return context.engagements.activePlayerFleet?.()?.selectPlayerTarget('player', targetId) ?? false;
}
