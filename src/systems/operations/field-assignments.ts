import type { LocalAsteroid } from '../../core/local-space-types';
import type { WorldMap } from '../../core/world-types';
import { narrowsSector } from '../../data/maps/narrows-sector';
export interface SupplyOrder {
  readonly id: string;
  readonly role: 'mining' | 'salvage' | 'freighter';
  readonly work?: FieldWork;
  readonly trail?: {
    readonly first: string;
    readonly second: string;
    readonly samples: readonly string[];
  };
  readonly chain?:
    | {
        readonly leg: 1;
        readonly next: Pick<SupplyOrder, 'targetId' | 'resourceId' | 'reward' | 'tons'>;
      }
    | { readonly leg: 2; readonly next?: never };
  readonly targetId: string;
  readonly resourceId: string;
  readonly tons: number;
  readonly collected: number;
  readonly reward: number;
  readonly deadline: number;
}

const jobs = {
  prospecting: { goal: 4, reward: 1800 },
  'deep-mining': { goal: 3, reward: 2700 },
  'claim-strategy': { goal: 10, reward: 4200 },
} as const;
export type FieldJob = keyof typeof jobs;
export interface FieldWork {
  readonly kind: FieldJob;
  readonly fieldId: string;
  readonly samples: readonly { id: string; amount: number }[];
}
const workFields = (world: WorldMap) =>
  world.locations.filter((l) => l.activities.mine && l.dangerLevel >= 2);
export function fieldOffers(day: number, port: string, world = narrowsSector): SupplyOrder[] {
  const fields = workFields(world);
  if (!fields.length) return [];
  return (Object.keys(jobs) as FieldJob[]).map((kind, i) => {
    const fieldId = fields[(Math.floor(day / 3) + i) % fields.length]!.id;
    const { goal, reward } = jobs[kind];
    return {
      id: 'field-' + day + '-' + kind,
      role: 'mining',
      targetId: port,
      resourceId: kind,
      tons: goal,
      collected: 0,
      reward,
      deadline: day + 14,
      work: { kind, fieldId, samples: [] },
    };
  });
}
export function validFieldWork(s: SupplyOrder, world = narrowsSector): boolean {
  const w = s.work;
  if (w === undefined) return true;
  if (
    !w ||
    s.role !== 'mining' ||
    !Object.hasOwn(jobs, w.kind) ||
    !workFields(world).some((l) => l.id === w.fieldId) ||
    !Array.isArray(w.samples)
  )
    return false;
  const limit = w.kind === 'prospecting' ? 1 : w.kind === 'deep-mining' ? 3 : 5;
  const job = jobs[w.kind];
  return (
    s.tons === job.goal &&
    s.resourceId === w.kind &&
    s.reward === job.reward &&
    w.samples.length <= job.goal &&
    w.samples.every(
      (p) =>
        p &&
        typeof p.id === 'string' &&
        p.id.length > 0 &&
        p.id.length <= 160 &&
        Number.isSafeInteger(p.amount) &&
        p.amount > 0 &&
        p.amount <= limit
    ) &&
    new Set(w.samples.map((p) => p.id)).size === w.samples.length &&
    w.samples.reduce((sum, p) => sum + p.amount, 0) === s.collected
  );
}
export interface FieldEvidence {
  fieldId: string;
  rock: LocalAsteroid;
  owner: string | null;
  extraction?: { resourceId: string; amount: number };
}
function sampleAmount(kind: FieldJob, { rock, owner, extraction }: FieldEvidence) {
  if (rock.scanLevel !== 'analyzed' || !rock.deposits.length) return 0;
  if (kind === 'prospecting') return extraction ? 0 : 1;
  if (!extraction || !Number.isSafeInteger(extraction.amount) || extraction.amount <= 0) return 0;
  if (kind === 'claim-strategy') return owner === 'player' ? extraction.amount : 0;
  const d = rock.deposits.find((p) => p.resourceId === extraction.resourceId);
  if (!d || d.oreCapacity <= 0 || (owner && owner !== 'player')) return 0;
  return Math.min(extraction.amount, Math.max(0, Math.floor(d.oreCapacity / 2) - d.oreRemaining));
}
export function recordFieldWork(order: SupplyOrder, evidence: FieldEvidence): SupplyOrder {
  const work = order.work;
  if (!work || work.fieldId !== evidence.fieldId || order.collected >= order.tons) return order;
  const id = evidence.rock.id;
  const previous = work.samples.find((s) => s.id === id)?.amount ?? 0;
  const cap = work.kind === 'prospecting' ? 1 : work.kind === 'deep-mining' ? 3 : 5;

  const delta = Math.min(
    order.tons - order.collected,
    cap - previous,
    sampleAmount(work.kind, evidence)
  );
  if (delta <= 0) return order;
  const samples = [...work.samples.filter((s) => s.id !== id), { id, amount: previous + delta }];
  return { ...order, collected: order.collected + delta, work: { ...work, samples } };
}
