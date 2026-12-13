import { createPodField } from './pod-recovery-fleet';
import { isLogisticsDepotId } from '../core/logistics-depot';
import { permanentSalvageField } from './game-controller-salvage-stocks';
import type { SalvageField, SectorSalvageEvent } from '../core/salvage-types';
import type { WorldLocation } from '../core/world-types';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';
import { fieldWorldFor } from './game-controller-field-world-bridge';
import { generateSalvageField } from '../systems/salvage';
import { generateSectorSalvageEventField } from '../systems/salvage/salvage-event-field-generator';

function getOrCreateEventField(
  context: ControllerRuntimeContext,
  sectorEvent: SectorSalvageEvent
): SalvageField {
  const existing = context.state.salvageEventFields.get(sectorEvent.id);
  if (existing) return existing;
  const field =
    sectorEvent.type === 'pod-recovery'
      ? createPodField(sectorEvent.fieldSeed, sectorEvent.id).field
      : generateSectorSalvageEventField(sectorEvent);
  context.state.salvageEventFields.set(sectorEvent.id, field);
  return field;
}

function regularField(
  context: ControllerRuntimeContext,
  location: WorldLocation,
  seed: number
): SalvageField {
  if (!location.activities.salvage) {
    return generateSalvageField(location.id, seed, location.dangerLevel);
  }
  const field = permanentSalvageField(context, location, seed);
  context.economy.wreckClaims.rememberField(field);
  return field;
}

/** Reuse the very same wreck objects in every visit; never re-roll combat salvage. */
export function fieldWithCareerCombatWrecks(
  context: ControllerRuntimeContext,
  location: WorldLocation,
  seed: number,
  preservedField?: SalvageField,
  sectorEvent?: SectorSalvageEvent | null
): SalvageField | undefined {
  if (preservedField) return preservedField;
  const world = fieldWorldFor(context);
  const combatWrecks = world.combatWrecks(location.id);
  let field: SalvageField | undefined;
  if (isLogisticsDepotId(location.id)) {
    field = permanentSalvageField(context, location, seed);
  } else if (sectorEvent) {
    field = getOrCreateEventField(context, sectorEvent);
  } else if (combatWrecks.length && location.activities.mine && !location.activities.salvage) {
    const miningField = world.field(location.id)?.instance;
    field = {
      id: 'combat-salvage-' + location.id,
      sourceLocationId: location.id,
      seed: miningField?.seed ?? seed,
      width: miningField?.width ?? 2400,
      height: miningField?.height ?? 1800,
      wrecks: combatWrecks,
    };
  } else if (location.activities.salvage || combatWrecks.length) {
    field = regularField(context, location, seed);
  }
  if (field && field.wrecks !== combatWrecks) {
    const known = new Set(field.wrecks.map((wreck) => wreck.id));
    for (const wreck of combatWrecks) {
      if (!known.has(wreck.id)) field.wrecks.push(wreck);
    }
  }
  return field;
}
