import { pirateGroupId, piratePortFaction } from '../../core/pirate-ports';
import { isSecurityDrone } from '../../core/security-drone';
import type { PortDefinition } from '../../core/port-types';
import { sectorPortByLocationId } from '../../data/ports/sector-ports';
import type { SectorNpcState } from '../../core/npc-types';
import { isIllegalResource } from '../../data/economy/economy-resources';
import type { NpcSectorService } from '../npcs/npc-sector-service';
import {
  customsInspectionChance,
  customsSecurityStrength,
  piracyProtectionFee,
  piracyProtectionShare,
  type CustomsSource,
  type SmugglingService,
} from './smuggling-types';
import {
  resolveNpcSmugglingInspection,
  finishNpcCustomsPursuit,
  type InspectionFinished,
  type CustomsPursuit,
  smugglingInspectorStrength,
} from './npc-smuggling-inspection';

export {
  npcSmugglingScan,
  resolveNpcSmugglingInspection,
  smugglingInspectorStrength,
} from './npc-smuggling-inspection';

export interface NpcSmugglingStats {
  inspections: number;
  cleanInspections: number;
  confiscatedUnits: number;
  finesPaid: number;
  escaped: number;
  resisted: number;
  illegalUnitsSold: number;
  protectionFees: number;
}

interface Runtime {
  readonly npcs: readonly SectorNpcState[];
  readonly sector: Pick<NpcSectorService, 'livePosition'>;
  readonly log: (message: string) => void;
  readonly random: () => number;
  readonly stats: NpcSmugglingStats;
  readonly recordLoss: (resourceId: string, amount: number) => void;
  readonly portById: (id: string) => PortDefinition | null;
  readonly pressure?: RegionalPressure;
  day: number;
  pursue?: CustomsPursuit;
}

type RegionalPressure = Pick<
  SmugglingService,
  'recordRegionalSale' | 'recordRegionalSeizure' | 'regionalInspectionPressure'
>;

export interface NpcSmugglingService {
  readonly stats: NpcSmugglingStats;
  bindPursuit(pursue: CustomsPursuit): void;
  tick(deltaSeconds: number): void;
  advanceDay(day: number): void;
  recordSale(npc: SectorNpcState, resourceId: string, quantity: number, gross: number): void;
}

function inspectionSettlement(ctx: Runtime, target: SectorNpcState): InspectionFinished {
  const beforeSeized = target.smugglingConfiscated ?? 0;
  const beforeFines = target.smugglingFinesPaid ?? 0;
  const cargoBefore = { ...target.cargo };
  return (result, settlement) => {
    if (result === 'pending') return;
    if (result === 'seized') {
      const losses =
        settlement?.losses ??
        Object.entries(cargoBefore)
          .map(([id, amount]) => ({ id, qty: amount - (target.cargo[id] ?? 0) }))
          .filter((item) => item.qty > 0);
      for (const { id, qty } of losses) {
        ctx.recordLoss(id, qty);
        ctx.pressure?.recordRegionalSeizure(target.locationId, qty);
      }
      ctx.stats.confiscatedUnits += settlement
        ? losses.reduce((sum, item) => sum + item.qty, 0)
        : (target.smugglingConfiscated ?? 0) - beforeSeized;
      ctx.stats.finesPaid += settlement?.finePaid ?? (target.smugglingFinesPaid ?? 0) - beforeFines;
    }
    target.smugglingInspectionCooldownSeconds = result === 'clear' ? 12 : 24;
    if (result === 'clear') ctx.stats.cleanInspections++;
    if (result === 'escaped') ctx.stats.escaped++;
    if (result === 'resisted') ctx.stats.resisted++;
    if (result !== 'clear')
      ctx.log('SEKTOR-ZOLL > ' + target.name.toUpperCase() + ' · ' + target.activity.toUpperCase());
  };
}
function inspect(
  ctx: Runtime,
  target: SectorNpcState,
  patrol: SectorNpcState | null,
  strength: number
): void {
  const settle = inspectionSettlement(ctx, target);
  ctx.stats.inspections++;
  const result = resolveNpcSmugglingInspection(
    target,
    patrol,
    strength,
    ctx.random,
    ctx.pursue,
    settle
  );
  settle(result);
}

function harborStrength(ctx: Runtime, id: string): number {
  if (piratePortFaction(id)) return 0;
  const port = ctx.portById(id);
  return port ? customsSecurityStrength(port.security) : 0;
}

function anomalyChance(
  ctx: Runtime,
  target: SectorNpcState,
  source: CustomsSource,
  strength: number
): number {
  const hasCargo = Object.entries(target.cargo).some(
    ([id, amount]) => isIllegalResource(id) && amount > 0
  );
  return customsInspectionChance(
    source,
    strength,
    target.smugglingSuspicion ?? 0,
    hasCargo ? 1 - (target.smugglingConcealment ?? 0) * 0.78 : null,
    ctx.pressure?.regionalInspectionPressure(target.locationId) ?? 0
  );
}

function checkHarborArrival(ctx: Runtime, target: SectorNpcState): void {
  const at = target.travel || target.combatMovement ? '' : target.locationId;
  const previous = target.smugglingLastArrivalId;
  if (!at) {
    target.smugglingLastArrivalId = '';
    return;
  }
  if (previous === at) return;
  target.smugglingLastArrivalId = at;
  const strength = harborStrength(ctx, at);
  const chance = anomalyChance(ctx, target, 'harbor', strength);
  if (strength > 0 && ctx.random() < chance) inspect(ctx, target, null, strength);
}

function nearestPatrol(
  ctx: Runtime,
  target: SectorNpcState,
  patrols: readonly SectorNpcState[]
): SectorNpcState | null {
  const position = ctx.sector.livePosition(target);
  return (
    patrols
      .map((patrol) => ({
        patrol,
        distance: Math.hypot(
          ctx.sector.livePosition(patrol).x - position.x,
          ctx.sector.livePosition(patrol).y - position.y
        ),
      }))
      .filter((result) => result.distance <= 650)
      .sort((a, b) => a.distance - b.distance)[0]?.patrol ?? null
  );
}

function checkPatrol(
  ctx: Runtime,
  target: SectorNpcState,
  patrols: readonly SectorNpcState[],
  dt: number
): void {
  if (!target.travel || target.combatMovement) return;
  const elapsed = (target.smugglingPatrolElapsedSeconds ?? 0) + dt;
  if (elapsed < 4) {
    target.smugglingPatrolElapsedSeconds = elapsed;
    return;
  }
  target.smugglingPatrolElapsedSeconds = 0;
  const patrol = nearestPatrol(ctx, target, patrols);
  if (!patrol) return;
  const strength = smugglingInspectorStrength(patrol);
  if (ctx.random() < anomalyChance(ctx, target, 'patrol', strength)) {
    inspect(ctx, target, patrol, strength);
  }
}

function tickSmuggling(ctx: Runtime, dt: number): void {
  if (!Number.isFinite(dt) || dt <= 0) return;
  const patrols = ctx.npcs.filter(
    (npc) =>
      npc.job === 'patrol' && !npc.combatMovement && npc.hullHp > 0 && !isSecurityDrone(npc.id)
  );
  for (const target of ctx.npcs) {
    if (!target.smuggler || target.pirate || target.hullHp <= 0) continue;
    target.smugglingInspectionCooldownSeconds = Math.max(
      0,
      (target.smugglingInspectionCooldownSeconds ?? 0) - dt
    );
    if (
      target.smugglingInspectionCooldownSeconds > 0 ||
      target.combatMovement ||
      target.smugglingPursuit
    )
      continue;
    checkHarborArrival(ctx, target);
    checkPatrol(ctx, target, patrols, dt);
  }
}

function settleProtectionFee(ctx: Runtime, npc: SectorNpcState, gross: number): void {
  if (!npc.smugglingProtectionFaction) return;
  const fee = Math.min(Math.max(0, npc.credits), piracyProtectionFee(gross));
  npc.credits = Math.max(0, npc.credits - fee);
  npc.smugglingProtectionFees = (npc.smugglingProtectionFees ?? 0) + fee;
  ctx.stats.protectionFees += fee;
  const fleet = ctx.npcs.filter(
    (pirate) => pirate.pirate && pirateGroupId(pirate) === npc.smugglingProtectionFaction
  );
  fleet.forEach((pirate, index) => {
    pirate.credits += piracyProtectionShare(fee, fleet.length, index);
  });
}

export function createNpcSmugglingService(
  npcs: readonly SectorNpcState[],
  sector: Pick<NpcSectorService, 'livePosition'>,
  log: (message: string) => void = () => {},
  random: () => number = Math.random,
  initialDay = 0,
  recordLoss: (resourceId: string, amount: number) => void = () => {},
  pressure?: RegionalPressure,
  portById = sectorPortByLocationId
): NpcSmugglingService {
  const ctx: Runtime = {
    npcs,
    sector,
    log,
    random,
    recordLoss,
    portById,
    ...(pressure && { pressure }),
    stats: {
      inspections: 0,
      cleanInspections: 0,
      confiscatedUnits: 0,
      finesPaid: 0,
      escaped: 0,
      resisted: 0,
      illegalUnitsSold: 0,
      protectionFees: 0,
    },
    day: Math.max(0, Math.floor(initialDay)),
  };
  return {
    stats: ctx.stats,
    bindPursuit(pursue) {
      ctx.pursue = pursue;
      for (const target of ctx.npcs) {
        const pending = target.smugglingPursuit;
        if (!pending) continue;
        const patrol = ctx.npcs.find((npc) => npc.id === pending.patrolId);
        const settle = inspectionSettlement(ctx, target);
        if (
          pending.phase === 'pursuit' &&
          patrol &&
          pursue(
            patrol,
            target,
            pending.resist,
            (outcome) => finishNpcCustomsPursuit(target, outcome, settle),
            pending.progress,
            true
          )
        )
          continue;
        finishNpcCustomsPursuit(target, 'interrupted', settle);
      }
    },
    advanceDay(nextDay) {
      const days = Math.max(0, Math.floor(nextDay) - ctx.day);
      if (days === 0) return;
      ctx.day += days;
      for (const npc of ctx.npcs) {
        npc.smugglingSuspicion = Math.max(0, (npc.smugglingSuspicion ?? 0) - days * 0.5);
      }
    },
    recordSale(npc, resourceId, quantity, gross) {
      if (!npc.smuggler || !isIllegalResource(resourceId) || quantity <= 0) return;
      ctx.stats.illegalUnitsSold += quantity;
      ctx.pressure?.recordRegionalSale(npc.locationId, resourceId, quantity);
      npc.smugglingSuspicion = Math.min(100, (npc.smugglingSuspicion ?? 0) + 2);
      settleProtectionFee(ctx, npc, gross);
    },
    tick(dt) {
      tickSmuggling(ctx, dt);
    },
  };
}
