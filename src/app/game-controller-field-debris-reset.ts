import type { ControllerRuntimeContext } from './game-controller-runtime-types';
import type { SalvageField, SectorSalvageEvent } from '../core/salvage-types';
import { fieldWorldFor } from './game-controller-field-world-bridge';
import { replenishSalvageDebris } from '../systems/operations/field-debris-replenishment';

function combatOwnsField(
  context: ControllerRuntimeContext,
  locationId: string,
  seed: number
): boolean {
  return (
    context.engagements.hasFieldCombat?.(locationId, seed) ??
    Boolean(context.engagements.fieldCombat?.(locationId, seed))
  );
}

/** A real new visit is the replenishment boundary; never mutate a shared live combat arena. */
export function replenishMiningVisit(context: ControllerRuntimeContext, locationId: string): void {
  const world = fieldWorldFor(context);
  const field = world.field(locationId);
  if (!field || combatOwnsField(context, locationId, field.instance.seed)) return;
  world.replenishAmbientDebris(locationId);
}

export function replenishSalvageVisit(
  context: ControllerRuntimeContext,
  field: SalvageField | undefined,
  reuseSeed: boolean,
  preservedField: SalvageField | undefined,
  sectorEvent: SectorSalvageEvent | null
): void {
  if (
    !field ||
    reuseSeed ||
    preservedField ||
    sectorEvent ||
    combatOwnsField(context, field.sourceLocationId, field.seed)
  )
    return;
  replenishSalvageDebris(field);
}

/** On a real return to the star map, refill only the departing native field. */
export function replenishDepartedField(context: ControllerRuntimeContext): void {
  const { state } = context;
  if (state.mode === 'local-space') {
    const instance = state.localSpace?.getSnapshot().instance;
    if (!instance) return;
    const world = fieldWorldFor(context);
    if (world.field(instance.sourceLocationId)?.instance !== instance) return;
    replenishMiningVisit(context, instance.sourceLocationId);
  } else if (state.mode === 'salvage-space') {
    replenishSalvageVisit(context, state.salvageScene?.getField(), false, undefined, null);
  }
}
