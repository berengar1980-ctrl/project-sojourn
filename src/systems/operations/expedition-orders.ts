import { careerTabUnlocked } from '../../core/career-access';
import type { WorldMap } from '../../core/world-types';
import { narrowsSector } from '../../data/maps/narrows-sector';
import type { FieldEvidence, SupplyOrder } from './field-assignments';
import type { SalvageWreck } from '../../core/salvage-types';

const routes = (world: WorldMap) => ({
  mining: world.locations.filter((l) => l.activities.mine && l.dangerLevel >= 2),
  salvage: world.locations.filter((l) => l.activities.salvage && !l.activities.dock),
});
const assignments = {
  mining: { key: 'mining-expedition', goal: 4, reward: 7200 },
  salvage: { key: 'salvage-expedition', goal: 3, reward: 8000 },
};
export interface SalvageEvidence {
  fieldId: string;
  wreck: SalvageWreck;
  component: boolean;
}
function supplyChain(offers: SupplyOrder[], day: number): SupplyOrder | undefined {
  const first = offers[0];
  if (!first) return;
  const second = offers.find(
    (o) => o.targetId !== first.targetId && o.resourceId !== first.resourceId
  );
  if (!second) return;
  const next = {
    targetId: second.targetId,
    resourceId: second.resourceId,
    tons: second.tons,
    reward: second.reward + 3500,
  };
  return { ...first, id: 'expedition-freight-' + day, deadline: day + 16, chain: { leg: 1, next } };
}
export function expeditionOffer(
  role: string,
  careerLevel: number,
  day: number,
  port: string,
  offers: SupplyOrder[],
  world = narrowsSector
): SupplyOrder | undefined {
  if (day < 0) return;
  if (role === 'freighter') {
    if (careerTabUnlocked({ shipRole: role, careerLevel }, 'expedition'))
      return supplyChain(offers, day);
    return;
  }
  if (role !== 'mining' && role !== 'salvage') return;
  const { key, goal, reward } = assignments[role];
  const sites = routes(world)[role];
  if (!careerTabUnlocked({ shipRole: role, careerLevel }, key) || sites.length < 2) return;
  const index = Math.floor(day / 3) % sites.length;
  return {
    role,
    id: key + '-' + day,
    resourceId: key,
    tons: goal,
    collected: 0,
    reward,
    deadline: day + 18,
    targetId: port,
    trail: { first: sites[index]!.id, second: sites[(index + 1) % sites.length]!.id, samples: [] },
  };
}

export function currentSite(order: SupplyOrder) {
  const trail = order.trail;
  if (!trail) return order.work?.fieldId;
  return order.collected < (order.role === 'mining' ? 2 : 1) ? trail.first : trail.second;
}
export function recordExpedition(s: SupplyOrder, e: FieldEvidence | SalvageEvidence): SupplyOrder {
  const t = s.trail;
  if (!t || s.collected >= s.tons || currentSite(s) !== e.fieldId) return s;
  if ('rock' in e) {
    if (
      s.role !== 'mining' ||
      e.rock.scanLevel !== 'analyzed' ||
      !e.extraction ||
      e.extraction.amount <= 0 ||
      (e.owner && e.owner !== 'player')
    )
      return s;
    const id = e.extraction.resourceId;
    if (!e.rock.deposits.some((d) => d.resourceId === id)) return s;
    return append(s, e.fieldId + '|' + id);
  }
  if (s.role !== 'salvage') return s;
  if (!s.collected) return e.wreck.containerVariant ? append(s, 'manifest') : s;
  if (!e.wreck.sectionVariant) return s;
  const updated = append(s, 'section|' + e.wreck.id);
  return e.component && updated.collected < updated.tons ? append(updated, 'technology') : updated;
}
function append(s: SupplyOrder, key: string): SupplyOrder {
  const t = s.trail!;
  if (t.samples.includes(key)) return s;
  return { ...s, collected: s.collected + 1, trail: { ...t, samples: [...t.samples, key] } };
}

function validTrail(s: SupplyOrder, world: WorldMap): boolean {
  const t = s.trail;
  if (!t || s.role === 'freighter' || s.work || s.chain || !Array.isArray(t.samples)) return false;
  const a = assignments[s.role];
  const fields = routes(world)[s.role];
  if (
    s.tons !== a.goal ||
    s.reward !== a.reward ||
    s.resourceId !== a.key ||
    t.first === t.second ||
    ![t.first, t.second].every((id) => fields.some((f) => f.id === id)) ||
    t.samples.length !== s.collected ||
    new Set(t.samples).size !== s.collected
  )
    return false;
  return t.samples.every((key, i) => {
    if (typeof key !== 'string' || !key || key.length > 256) return false;
    if (s.role === 'mining') return key.startsWith((i < 2 ? t.first : t.second) + '|');
    return i === 0
      ? key === 'manifest'
      : key.startsWith('section|') || (i === 2 && key === 'technology');
  });
}
export function validExpedition(s: SupplyOrder, world = narrowsSector): boolean {
  if (s.trail !== undefined) return validTrail(s, world);
  if (s.chain === undefined) return true;
  if (!s.chain || s.role !== 'freighter' || s.work || s.collected !== 0) return false;
  if (s.chain.leg === 2) return s.chain.next === undefined;
  const n = s.chain.next;
  return (
    s.chain.leg === 1 &&
    !!n &&
    typeof n.targetId === 'string' &&
    !!n.targetId &&
    n.targetId !== s.targetId &&
    typeof n.resourceId === 'string' &&
    !!n.resourceId &&
    n.resourceId !== s.resourceId &&
    Number.isSafeInteger(n.tons) &&
    n.tons > 0 &&
    Number.isSafeInteger(n.reward) &&
    n.reward > 0
  );
}
