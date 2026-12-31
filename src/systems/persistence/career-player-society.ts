import type { WorldMap } from '../../core/world-types';
import type { PlayerEconomyState } from '../../core/economy-types';
import type { SectorNpcState } from '../../core/npc-types';
import {
  createSmugglingService,
  type SmugglingService,
  type SmugglingState,
} from '../economy/smuggling-service';
import {
  createTradeCharterService,
  type TradeCharterId,
  type TradeCharterService,
} from '../economy/trade-charter-service';
import {
  createFactionReputationService,
  type FactionReputationService,
  type FactionReputationSnapshot,
} from '../reputation/faction-reputation-service';
import {
  stageFreightCheckpoint,
  type FreightCheckpoint,
} from '../operations/freight-contract-checkpoint';
import { cloneCareerJson } from './career-save-contract';

export interface CareerPlayerSocietyCheckpoint {
  readonly version: 1;
  readonly charter: TradeCharterId | null;
  readonly smuggling: SmugglingState;
  readonly reputation: FactionReputationSnapshot;
  readonly freight?: FreightCheckpoint;
}

export interface StagedCareerPlayerSociety {
  readonly charter: TradeCharterService;
  readonly smuggling: SmugglingService;
  readonly reputation: FactionReputationService;
  readonly freight?: FreightCheckpoint;
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validSmugglingValues(value: Record<string, unknown>): boolean {
  return (
    typeof value.hiddenHoldIntel === 'boolean' &&
    typeof value.hiddenHoldIntelContacted === 'boolean' &&
    (value.hiddenHoldIntelDeferred === undefined ||
      typeof value.hiddenHoldIntelDeferred === 'boolean') &&
    typeof value.suspicion === 'number' &&
    Number.isFinite(value.suspicion) &&
    value.suspicion >= 0 &&
    value.suspicion <= 100 &&
    typeof value.totalProtectionFees === 'number' &&
    Number.isFinite(value.totalProtectionFees) &&
    value.totalProtectionFees >= 0 &&
    (value.protectionFaction === undefined ||
      ['pirates', 'pirates2'].includes(value.protectionFaction as string))
  );
}

function validSmugglingHolds(
  holds: Record<string, unknown>,
  shipIds: ReadonlySet<string>
): boolean {
  return Object.entries(holds).every(
    ([id, hold]) =>
      shipIds.has(id) && record(hold) && hold.shipId === id && typeof hold.installedAt === 'string'
  );
}

function validActiveCustoms(value: Record<string, unknown>): boolean {
  if (value.stage !== 'pursuit' && value.stage !== 'combat')
    return value.chaseProgress === undefined;
  if (value.source !== 'patrol' || typeof value.patrolId !== 'string' || !value.patrolId)
    return false;
  if (value.stage === 'combat')
    return value.outcome === 'resisted' && value.chaseProgress === undefined;
  const progress = value.chaseProgress;
  return (
    record(progress) &&
    ['initialDistance', 'elapsedSeconds', 'idleSeconds', 'bestDistance'].every((key) => {
      const n = progress[key];
      return (
        (key !== 'initialDistance' && n === undefined) ||
        (typeof n === 'number' && Number.isFinite(n) && n >= 0)
      );
    })
  );
}
function validSmugglingInspection(value: unknown): boolean {
  if (value === null) return true;
  if (!record(value)) return false;
  return (
    ['harbor', 'patrol'].includes(value.source as string) &&
    typeof value.locationId === 'string' &&
    ['request', 'result', 'pursuit', 'combat'].includes(value.stage as string) &&
    validActiveCustoms(value) &&
    typeof value.papersTried === 'boolean' &&
    typeof value.bribeTried === 'boolean' &&
    typeof value.strength === 'number' &&
    Number.isFinite(value.strength)
  );
}

function validRegionalPressure(value: unknown): boolean {
  if (value === undefined) return true;
  return (
    record(value) &&
    Object.values(value).every(
      (entry) =>
        record(entry) &&
        typeof entry.crime === 'number' &&
        Number.isFinite(entry.crime) &&
        entry.crime >= 0 &&
        entry.crime <= 100 &&
        typeof entry.attention === 'number' &&
        Number.isFinite(entry.attention) &&
        entry.attention >= 0 &&
        entry.attention <= 100
    )
  );
}

function validSmuggling(value: unknown, shipIds: ReadonlySet<string>): boolean {
  return (
    record(value) &&
    record(value.holds) &&
    validSmugglingValues(value) &&
    validRegionalPressure(value.locationPressure) &&
    validSmugglingHolds(value.holds, shipIds) &&
    validSmugglingInspection(value.inspection)
  );
}

function migrateFactionReputation(
  value: unknown,
  factionIds: readonly string[]
): FactionReputationSnapshot {
  if (!record(value) || !record(value.scores)) return value as FactionReputationSnapshot;
  const scores = { ...value.scores };
  if (
    factionIds.includes('veylan') &&
    factionIds.includes('mercator') &&
    !Object.hasOwn(scores, 'veylan') &&
    !Object.hasOwn(scores, 'mercator')
  ) {
    scores.veylan = 0;
    scores.mercator = 0;
  }
  if (
    factionIds.includes('pirates') &&
    factionIds.includes('pirates2') &&
    Object.hasOwn(scores, 'corsairs') &&
    !Object.hasOwn(scores, 'pirates') &&
    !Object.hasOwn(scores, 'pirates2')
  ) {
    scores.pirates = scores.corsairs;
    scores.pirates2 = scores.corsairs;
  }
  return { scores } as FactionReputationSnapshot;
}

export function stageCareerPlayerSociety(
  candidate: unknown,
  player: PlayerEconomyState,
  npcs: readonly SectorNpcState[],
  shipIds: readonly string[],
  factionIds: readonly string[],
  recordLoss?: (resourceId: string, amount: number) => void,
  world?: WorldMap
): StagedCareerPlayerSociety {
  const saved = cloneCareerJson(candidate);
  if (
    !record(saved) ||
    saved.version !== 1 ||
    ![null, 'independent', 'veylan', 'mercator'].includes(saved.charter as string | null) ||
    !validSmuggling(saved.smuggling, new Set(shipIds))
  ) {
    throw new Error('Invalid career smuggling or trade charter checkpoint');
  }
  const charter = createTradeCharterService(player, saved.charter as TradeCharterId | null);
  const smuggling = createSmugglingService(player, npcs, recordLoss);
  Object.assign(smuggling.state, saved.smuggling as SmugglingState);
  const reputation = createFactionReputationService(
    factionIds,
    migrateFactionReputation(saved.reputation, factionIds)
  );
  smuggling.bindReputation(reputation);
  const freight =
    saved.freight === undefined ? undefined : stageFreightCheckpoint(saved.freight, player, world);
  return { charter, smuggling, reputation, ...(freight && { freight }) };
}

export function captureCareerPlayerSociety(
  state: StagedCareerPlayerSociety
): CareerPlayerSocietyCheckpoint {
  return cloneCareerJson({
    version: 1 as const,
    charter: state.charter.active,
    smuggling: state.smuggling.state,
    reputation: state.reputation.snapshot(),
    ...(state.freight && { freight: state.freight }),
  });
}
