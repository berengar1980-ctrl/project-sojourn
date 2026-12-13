import { decodedRecorders } from './relic-hunt';
import { salvageRelicChance } from '../crew/crew-skill-effects';
import { salvageStockId } from './salvage-stock-id';
import type {
  SalvageComponentRecoveryResult,
  SalvageField,
  SalvageRecoveryResult,
  SalvageWreck,
} from '../../core/salvage-types';
import type { ShipComponentType } from '../../core/ship-types';
import {
  advanceSalvageCycleProgress,
  salvageResourceYieldAmount,
} from './salvage-operation-progress';
import { wreckRequiresBoarding } from './salvage-boarding-rules';
import type { ShipSalvageSetup } from '../ships/ship-salvage-capability';

export interface SalvageResourceCollector {
  (
    resourceId: string,
    requestedQuantity: number,
    cargoCapacityTons: number,
    originId?: string,
    sourceId?: string
  ): number;
}

export interface SalvageComponentCollector {
  (
    type: ShipComponentType,
    componentId: string,
    sourceWreckId: string,
    cargoCapacityTons: number
  ): boolean;
}

export interface SalvageFieldService {
  readonly field: SalvageField;
  inspectWreck(wreckId: string): SalvageWreck | null;
  componentChance(wreckId: string): number | null;
  recoverComponent(wreckId: string): SalvageComponentRecoveryResult | null;
  recoverResource(wreckId: string, resourceId?: string): SalvageRecoveryResult | null;
}

/** Transient material queue; all stock mutations still use the field service. */
export class SalvageMaterialWork {
  private resourceIds: readonly string[] = [];
  lastRecovery: SalvageRecoveryResult | null = null;
  recoverySerial = 0;

  constructor(
    private readonly service: SalvageFieldService,
    private readonly setup: ShipSalvageSetup,
    private readonly crewSkill: number
  ) {}

  start(wreck: SalvageWreck, resourceIds: string | readonly string[]): string | null {
    const selected = new Set(typeof resourceIds === 'string' ? [resourceIds] : resourceIds);
    const available = wreck.resources
      .filter((entry) => entry.remainingAmount > 0 && selected.has(entry.resourceId))
      .map((entry) => entry.resourceId);
    const first = available[0];
    if (first === undefined) return null;
    this.resourceIds = available;
    return first;
  }

  clear(): void {
    this.resourceIds = [];
  }

  private next(wreck: SalvageWreck): string | null {
    return (
      this.resourceIds.find((resourceId) =>
        wreck.resources.some(
          (entry) => entry.resourceId === resourceId && entry.remainingAmount > 0
        )
      ) ?? null
    );
  }

  advance(
    wreck: SalvageWreck,
    elapsed: number,
    deltaSeconds: number
  ): { elapsed: number; activeResourceId: string | null } {
    const activeResourceId = this.next(wreck);
    if (!activeResourceId || deltaSeconds <= 0) return { elapsed, activeResourceId };
    const cycle = advanceSalvageCycleProgress(
      elapsed,
      deltaSeconds,
      this.setup.cycleSeconds,
      this.crewSkill
    );
    if (!cycle.completed) return { elapsed: cycle.elapsed, activeResourceId };
    const recovery = this.service.recoverResource(wreck.id, activeResourceId);
    if (recovery) {
      this.lastRecovery = recovery;
      this.recoverySerial += 1;
    }
    return {
      elapsed: cycle.elapsed,
      activeResourceId: recovery ? this.next(wreck) : null,
    };
  }
}

function deterministicComponentRoll(field: SalvageField, wreck: SalvageWreck): number {
  const source = field.seed + ':' + wreck.id + ':' + (wreck.component?.componentId ?? '');
  let hash = 2166136261;
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}

export function salvageComponentRecoveryChance(
  setup: ShipSalvageSetup,
  crewSkill: number,
  difficulty: number
): number {
  return Math.max(
    12,
    Math.min(95, Math.round(50 + crewSkill * 0.45 + setup.chanceBonus - difficulty * 0.3))
  );
}

function availableComponentChance(
  field: SalvageField,
  wreck: SalvageWreck | null,
  setup: ShipSalvageSetup,
  crewSkill: number
): number | null {
  if (!wreck?.component || wreck.componentStatus !== 'available') return null;
  if (wreckRequiresBoarding(wreck)) return null;
  const base = salvageComponentRecoveryChance(setup, crewSkill, wreck.component.recoveryDifficulty);
  if (wreck.relicRole !== 'vault') return base;
  const decoded = decodedRecorders(field.wrecks);
  if (!decoded) return null;
  if (decoded === 3) return 100;
  return Math.min(
    95,
    base + Math.round(salvageRelicChance(crewSkill) * 100) + (decoded === 2 ? 15 : 0)
  );
}

export function createSalvageFieldService(options: {
  readonly field: SalvageField;
  readonly setup: ShipSalvageSetup;
  readonly crewSkill: number;
  readonly collect: SalvageResourceCollector;
  readonly collectComponent?: SalvageComponentCollector;
}): SalvageFieldService {
  const { field, setup, crewSkill, collect, collectComponent } = options;

  const findWreck = (wreckId: string): SalvageWreck | null =>
    field.wrecks.find((wreck) => wreck.id === wreckId) ?? null;

  return {
    field,

    inspectWreck(wreckId) {
      const wreck = findWreck(wreckId);
      if (!wreck) return null;
      wreck.inspected = true;
      wreck.scanLevel = 'analyzed';
      return wreck;
    },

    componentChance(wreckId) {
      return availableComponentChance(field, findWreck(wreckId), setup, crewSkill);
    },

    recoverComponent(wreckId) {
      if (!setup.available) return null;
      const wreck = findWreck(wreckId);
      if (!wreck?.inspected || !wreck.component || wreck.componentStatus !== 'available') {
        return null;
      }
      const chancePercent = availableComponentChance(field, wreck, setup, crewSkill);
      if (chancePercent === null) return null;
      if (deterministicComponentRoll(field, wreck) * 100 >= chancePercent) {
        wreck.componentStatus = 'destroyed';
        return {
          wreckId,
          componentId: wreck.component.componentId,
          outcome: 'destroyed',
          chancePercent,
        };
      }

      const stored =
        collectComponent?.(
          wreck.component.type,
          wreck.component.componentId,
          wreck.id,
          setup.cargoCapacityTons
        ) ?? false;
      if (!stored) {
        return {
          wreckId,
          componentId: wreck.component.componentId,
          outcome: 'no_space',
          chancePercent,
        };
      }

      wreck.componentStatus = 'recovered';
      return {
        wreckId,
        componentId: wreck.component.componentId,
        outcome: 'recovered',
        chancePercent,
      };
    },

    recoverResource(wreckId, resourceId) {
      if (!setup.available) return null;
      const wreck = findWreck(wreckId);
      // External material stripping does not require the interior to be secured.
      if (!wreck?.inspected) return null;

      const deposit =
        wreck.resources.find(
          (entry) =>
            entry.remainingAmount > 0 &&
            (resourceId === undefined || entry.resourceId === resourceId)
        ) ?? null;
      if (!deposit) return null;

      const baseAmount = 3 + wreck.quality * 2;
      const wanted = salvageResourceYieldAmount(baseAmount, setup.yieldMultiplier, crewSkill);
      const recovered = collect(
        deposit.resourceId,
        Math.min(wanted, deposit.remainingAmount),
        setup.cargoCapacityTons,
        field.sourceLocationId,
        salvageStockId(field, wreck)
      );
      if (recovered <= 0) return null;

      deposit.remainingAmount = Math.max(0, deposit.remainingAmount - recovered);
      const depleted = wreck.resources.every((entry) => entry.remainingAmount <= 0);
      return {
        wreckId: wreck.id,
        resourceId: deposit.resourceId,
        recovered,
        remaining: deposit.remainingAmount,
        depleted,
      };
    },
  };
}
