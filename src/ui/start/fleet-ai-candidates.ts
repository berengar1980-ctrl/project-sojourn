import {
  SHIP_COMPONENT_CATALOG,
  type ShipComponentDefinition,
} from '../../data/ships/ship-component-catalog';
import { SHIP_UPGRADE_STAGES, shipWithUpgradeStage } from '../../data/ships/ship-upgrade-rules';
import { crewDefinitions } from '../../data/crew/crew-definitions';
import type { ShipComponentType, ShipDefinition } from '../../core/ship-types';
import { nativeWeaponDamage } from '../../systems/combat/combat-native-damage';
import {
  effectiveWeaponCycleSeconds,
  FIRE_CONTROL_CADENCE_SECONDS,
} from '../../systems/combat/combat-weapon-fire-control';
import { calculateShipModeEnergy } from '../../systems/ships/ship-component-service';
import { validShipSlotChange } from '../../systems/ships/ship-loadout-service';
import {
  getPlayerShipDefinition,
  getPlayerShipDefinitions,
  shipActiveCombatWeaponMounts,
} from '../../systems/ships';
import {
  duelCombatant,
  duelInstalledComponents,
  duelShip,
  type DuelDraft,
} from './duel-combatant-setup';
import { fleetDraftCost, fleetTeamError, MAX_BUDGET_FLEET_SIZE } from './fleet-budget-roster';
import type { DuelMapKind } from '../../systems/combat/duel-arena-presets';

const PROFILES = ['balanced', 'shield', 'hull', 'range', 'defense'] as const;
type Profile = (typeof PROFILES)[number];
const COUNTS = [6, 3, 2, 1] as const;

function weaponValue(part: ShipComponentDefinition, profile: Profile): number {
  const weapon = part.weapon!;
  const damage = nativeWeaponDamage(part);
  const cycle = effectiveWeaponCycleSeconds(weapon, 1);
  const s = damage.shieldDamage / cycle;
  const h = damage.hullDamage / cycle;
  switch (profile) {
    case 'shield':
      return 3 * s + h;
    case 'hull':
      return s + 3 * h;
    case 'range':
      return (s + h) * (weapon.rangeMeters / 750);
    default:
      return 2 * Math.min(s, h) + (s + h) * 0.3;
  }
}

function captain(profile: Profile): string {
  const score = (member: (typeof crewDefinitions)[number]) => {
    const { piloting, sensors, weapons, engineering } = member.skills;
    return (
      piloting * (profile === 'range' ? 2 : 1) +
      sensors +
      weapons * (profile === 'defense' ? 1 : 2) +
      engineering * (profile === 'defense' ? 3 : 1)
    );
  };
  return [...crewDefinitions].sort((a, b) => score(b) - score(a))[0]!.id;
}

function allowed(ship: ShipDefinition, type: ShipComponentType, slot: number) {
  return (SHIP_COMPONENT_CATALOG[type] ?? []).filter((part) =>
    validShipSlotChange(ship, type, slot, part.id)
  );
}

function poweredDraft(ship: ShipDefinition, draft: DuelDraft, budget: number): DuelDraft | null {
  const base = { ...draft, reactorId: '' };
  const power = calculateShipModeEnergy(duelInstalledComponents(base)).combat;
  const cost = fleetDraftCost(base);
  const reactor = allowed(ship, 'reactor', 0)
    .sort((a, b) => a.cost - b.cost)
    .find((part) => (part.output ?? 0) >= power && cost + part.cost <= budget);
  return reactor ? { ...draft, reactorId: reactor.id } : null;
}

function fitWeapons(
  ship: ShipDefinition,
  draft: DuelDraft,
  profile: Profile,
  budget: number,
  starter = false
) {
  for (const { slotIndex } of shipActiveCombatWeaponMounts(ship)) {
    const parts = allowed(ship, 'weapon', slotIndex)
      .filter((part) => !starter || part.tier === 1)
      .sort((a, b) => weaponValue(b, profile) - weaponValue(a, profile));
    for (const part of parts) {
      const weapons = [...draft.weapons];
      weapons[slotIndex] = part.id;
      const next = poweredDraft(ship, { ...draft, weapons }, budget);
      if (next) {
        draft = next;
        break;
      }
    }
  }
  return draft;
}

function improveSystems(ship: ShipDefinition, draft: DuelDraft, profile: Profile, budget: number) {
  const systems = [
    ['shield', 'shieldId'],
    ['engine', 'engineId'],
    ['sensor', 'sensorId'],
    ['hull', 'hullId'],
    ['armor', 'armorId'],
  ] as const;
  const priority = profile === 'range' ? [1, 2, 0, 3, 4] : [0, 3, 4, 1, 2];
  for (const index of priority) {
    const [type, key] = systems[index]!;
    for (const part of allowed(ship, type, 0).sort((a, b) => b.tier - a.tier)) {
      const next = poweredDraft(ship, { ...draft, [key]: part.id }, budget);
      if (next) {
        draft = next;
        break;
      }
    }
  }
  return draft;
}

function buildCandidate(ship: ShipDefinition, profile: Profile, budget: number): DuelDraft | null {
  const slots = Math.max(
    0,
    ...shipActiveCombatWeaponMounts(ship).map((mount) => mount.slotIndex + 1)
  );
  const starting = poweredDraft(
    ship,
    {
      shipId: ship.id,
      upgradeStage: ship.upgradeStage!,
      crewId: captain(profile),
      weapons: Array.from({ length: slots }, () => ''),
      mines: [],
    },
    budget
  );
  if (!starting) return null;
  let draft = fitWeapons(ship, starting, profile, budget, true);
  if (!draft.weapons.some(Boolean)) return null;
  if (profile === 'defense') draft = improveSystems(ship, draft, profile, budget);
  draft = fitWeapons(ship, draft, profile, budget);
  if (profile !== 'defense') draft = improveSystems(ship, draft, profile, budget);
  if (profile === 'defense') {
    const mine = allowed(ship, 'mine', 0).sort((a, b) => a.cost - b.cost)[0];
    if (mine) draft = poweredDraft(ship, { ...draft, mines: [mine.id] }, budget) ?? draft;
  }
  return fleetTeamError([draft], budget) ? null : draft;
}

function estimate(draft: DuelDraft, profile: Profile): number {
  const parts = SHIP_COMPONENT_CATALOG.weapon ?? [];
  const firepower = draft.weapons.reduce((sum, id) => {
    const part = parts.find((item) => item.id === id);
    return sum + (part ? weaponValue(part, profile) : 0);
  }, 0);
  return firepower * (1 + (draft.upgradeStage ?? 1) * 0.1);
}

/** Shortlist diverse, legal alternatives; the model, not this helper, chooses the fleet. */
export function fleetAiCandidateDrafts(
  budget: number,
  includeHull: (ship: ShipDefinition) => boolean = () => true
) {
  const hulls = getPlayerShipDefinitions()
    .filter(includeHull)
    .flatMap((ship) => SHIP_UPGRADE_STAGES.map((stage) => shipWithUpgradeStage(ship, stage)));
  const result: { profile: Profile; draft: DuelDraft }[] = [];
  const seen = new Set<string>();
  const represented = new Set<string>();
  for (const count of COUNTS) {
    const cap = Math.floor(budget / count);
    for (const profile of PROFILES) {
      const drafts = hulls
        .map((ship) => buildCandidate(ship, profile, cap))
        .filter((draft): draft is DuelDraft => draft !== null)
        .sort((a, b) => estimate(b, profile) - estimate(a, profile));
      const unique = drafts.filter((draft) => !seen.has(JSON.stringify(draft)));
      const pick = unique.find((draft) => !represented.has(draft.shipId)) ?? unique[0];
      if (pick) {
        seen.add(JSON.stringify(pick));
        represented.add(pick.shipId);
        result.push({ profile, draft: pick });
      }
    }
  }
  return result;
}

const REFIT_SYSTEMS = [
  ['reactor', 'reactorId'],
  ['engine', 'engineId'],
  ['shield', 'shieldId'],
  ['sensor', 'sensorId'],
  ['hull', 'hullId'],
  ['armor', 'armorId'],
  ['tractor', 'tractorId'],
  ['mining', 'miningId'],
  ['salvage', 'salvageId'],
  ['cargo', 'cargoId'],
] as const;

export function fleetAiRefitTargets(draft: DuelDraft) {
  const ship = duelShip(draft, getPlayerShipDefinition(draft.shipId)!);
  const installed = duelInstalledComponents(draft);
  const targets = [
    ...shipActiveCombatWeaponMounts(ship).map(({ slotIndex }) => ({
      type: 'weapon' as const,
      slot: slotIndex,
    })),
    ...Array.from({ length: draft.upgradeStage ?? 1 }, (_, slot) => ({
      type: 'mine' as const,
      slot,
    })),
    ...REFIT_SYSTEMS.map(([type]) => ({ type, slot: 0 })),
  ];
  return targets
    .filter(({ type, slot }) => allowed(ship, type, slot).length > 0)
    .map(({ type, slot }) => ({ type, slot, current: installed[type][slot] ?? '' }));
}

function replaceComponent(draft: DuelDraft, type: ShipComponentType, slot: number, id: string) {
  if (type === 'weapon' || type === 'mine') {
    const key = type === 'weapon' ? 'weapons' : 'mines';
    const ids = [...draft[key]];
    while (ids.length <= slot) ids.push('');
    ids[slot] = id;
    return { ...draft, [key]: ids };
  }
  const system = REFIT_SYSTEMS.find(([category]) => category === type);
  if (!system) throw new Error('Unknown refit category');
  return { ...draft, [system[1]]: id };
}

/** Detached alternatives for a single slot; no catalog or lobby changes. */
export function fleetAiRefitDrafts(draft: DuelDraft, type: unknown, slot: unknown, budget: number) {
  const target = fleetAiRefitTargets(draft).find(
    (entry) => entry.type === type && entry.slot === slot
  );
  if (!target) throw new Error('Unknown refit target');
  const ship = duelShip(draft, getPlayerShipDefinition(draft.shipId)!);
  const parts = allowed(ship, target.type, target.slot);
  const ids = parts.map((part) => part.id);
  if (target.type !== 'reactor' && target.type !== 'engine') ids.push('');
  return ids
    .filter((id) => id !== target.current)
    .map((id) => ({
      id,
      name: parts.find((part) => part.id === id)?.name ?? 'Empty slot',
      draft: replaceComponent(draft, target.type, target.slot, id),
    }))
    .filter(({ draft: next }) => next.weapons.some(Boolean) && !fleetTeamError([next], budget));
}

function playerAppearance(ship: ShipDefinition): boolean {
  if (ship.id.startsWith('patrol-')) return ship.id === 'patrol-60m-player-03';
  if (ship.id.startsWith('salvage-')) return ship.id === 'salvage-100m-player-03';
  return true;
}

function recommendationStats(draft: DuelDraft, map: DuelMapKind) {
  const setup = duelCombatant(0, draft, getPlayerShipDefinition(draft.shipId)!);
  const preferredRange = map === 'empty' ? 1200 : 750;
  let shield = 0;
  let hull = 0;
  let shotRate = 0;
  for (const [index, part] of setup.weapons.entries()) {
    if (!part.weapon) continue;
    const damage = nativeWeaponDamage(part);
    const rate = 1 / effectiveWeaponCycleSeconds(part.weapon, setup.cycleTimeMultiplier);
    const arc = Math.min(
      part.weapon.arcDegrees ?? 360,
      setup.weaponMounts?.[index]?.arcDegrees ?? 360
    );
    const coverage = 0.65 + (0.35 * arc) / 360;
    const range = Math.min(1, part.weapon.rangeMeters / preferredRange);
    const weight = rate * coverage * range;
    shield += damage.shieldDamage * weight;
    hull += damage.hullDamage * weight;
    shotRate += rate;
  }
  const fireControl = Math.min(1, 1 / (FIRE_CONTROL_CADENCE_SECONDS * shotRate));
  const mobility = 0.85 + 0.15 * Math.min(1.5, (setup.combatSpeed ?? 100) / 100);
  const accuracy = setup.hitChance * setup.damageMultiplier * fireControl * mobility;
  return {
    draft,
    cost: fleetDraftCost(draft),
    shield: shield * accuracy,
    hull: hull * accuracy,
    durability: (setup.hullHp + setup.shieldHp) * (1 + setup.dodgeChance),
  };
}

type RecommendationStats = ReturnType<typeof recommendationStats>;

// Harmonic mean rewards complementary damage across the whole team, not each ship separately.
function fleetStrength(shield: number, hull: number, durability: number): number {
  return ((2 * shield * hull) / Math.max(1, shield + hull)) * Math.sqrt(durability);
}

/** Deterministic budgeted search of the legal shortlist; not a simulated win prediction. */
function strongestCombination(candidates: RecommendationStats[], budget: number): DuelDraft[] {
  let best: DuelDraft[] = [];
  let bestScore = -1;
  let bestCost = 0;
  const path: DuelDraft[] = [];
  function visit(start: number, cost: number, shield: number, hull: number, durability: number) {
    if (path.length) {
      const score = fleetStrength(shield, hull, durability);
      if (score > bestScore || (score === bestScore && cost < bestCost)) {
        best = [...path];
        bestScore = score;
        bestCost = cost;
      }
    }
    if (path.length === MAX_BUDGET_FLEET_SIZE) return;
    for (let i = start; i < candidates.length; i++) {
      const ship = candidates[i]!;
      if (cost + ship.cost > budget) continue;
      path.push(ship.draft);
      visit(
        i,
        cost + ship.cost,
        shield + ship.shield,
        hull + ship.hull,
        durability + ship.durability
      );
      path.pop();
    }
  }
  visit(0, 0, 0, 0, 0);
  return best.map((draft) => structuredClone(draft));
}

export function recommendPlayerFleet(budget: number, map: DuelMapKind): DuelDraft[] {
  if (!Number.isSafeInteger(budget) || budget <= 0) return [];
  const candidates = fleetAiCandidateDrafts(budget, playerAppearance).map(({ draft }) =>
    recommendationStats(draft, map)
  );
  const fleet = strongestCombination(candidates, budget);
  return fleetTeamError(fleet, budget) ? [] : fleet;
}
