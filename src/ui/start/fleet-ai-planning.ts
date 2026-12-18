import { SHIP_UPGRADE_RULES, MAX_COMPONENT_TIER } from '../../data/ships/ship-upgrade-rules';
import type { ShipComponentType, ShipWeaponProfile } from '../../core/ship-types';
import type { CrewDefinition } from '../../core/crew-types';
import { SHIP_COMPONENT_CATALOG } from '../../data/ships/ship-component-catalog';
import { crewDefinitions, crewDefinitionById } from '../../data/crew/crew-definitions';
import { COMBAT_MAP_HEIGHT, COMBAT_MAP_WIDTH } from '../../core/combat-map-dimensions';
import { DUEL_MAPS } from '../../systems/combat/duel-arena-presets';
import { nativeWeaponDamage, nativeMineDamage } from '../../systems/combat/combat-native-damage';
import { weaponKind } from '../../systems/combat/strategic-combat-geometry';
import { projectileSpeed } from '../../systems/combat/strategic-combat-damage';
import { missileFlightProfile } from '../../core/missile-flight-profile';
import {
  effectiveWeaponCycleSeconds,
  FIRE_CONTROL_CADENCE_SECONDS,
} from '../../systems/combat/combat-weapon-fire-control';
import { MINES_PER_SLOT } from '../../systems/combat/combat-loadout-mounts';
import {
  fitsWeaponHardpoint,
  getPlayerShipDefinition,
  getPlayerShipDefinitions,
  resolveShipGameplayStats,
  resolveShipCombatMovementStats,
  shipActiveCombatWeaponMounts,
  type ShipDefinition,
} from '../../systems/ships';
import { shipPurchasePrice } from '../../systems/ships/ship-ownership-service';
import { duelCombatant, type DuelDraft } from './duel-combatant-setup';
import { fleetTeamCost, fleetDraftCost, MAX_BUDGET_FLEET_SIZE } from './fleet-budget-roster';
import { parseFleetBridgeTeam } from './fleet-bridge-config';
import { previewFleetFlight } from './fleet-ai-flight-preview';
import {
  fleetAiCandidateDrafts,
  fleetAiRefitDrafts,
  fleetAiRefitTargets,
} from './fleet-ai-candidates';

export interface FleetPlanContext {
  budget: number;
  map: string;
}

export interface FleetPlanTag {
  planId: string;
  battleId: string;
  budget: number;
}

const PAGE_SIZE = 8;
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Expected object');
  return value as Record<string, unknown>;
}

function page<T>(items: readonly T[], requested: unknown, limit = PAGE_SIZE) {
  const offset = requested ?? 0;
  if (
    typeof offset !== 'number' ||
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    offset > items.length
  )
    throw new Error('Invalid catalog offset');
  return {
    items: items.slice(offset, offset + limit),
    nextOffset: offset + limit < items.length ? offset + limit : null,
    total: items.length,
  };
}

function hullSummary(ship: ShipDefinition) {
  const stats = resolveShipGameplayStats(ship);
  return {
    id: ship.id,
    name: ship.name,
    role: ship.role,
    lengthMeters: ship.nominalLengthMeters,
    price: shipPurchasePrice(ship),
    upgradePrices: {
      2: shipPurchasePrice(ship) * SHIP_UPGRADE_RULES[2].cost,
      3: shipPurchasePrice(ship) * SHIP_UPGRADE_RULES[3].cost,
    },
    baseHullHp: stats.hullPoints,
    baseShieldHp: ship.sprite.hardpoints.shield.maxHp,
    shieldModifier: stats.shieldModifier,
    weaponSlots: stats.weaponSlots,
    crewBerths: stats.crewBerths,
    maxComponentTier: stats.maxComponentTier,
    baseMovement: resolveShipCombatMovementStats(ship),
  };
}

function hullDetails(id: unknown) {
  const ship = typeof id === 'string' ? getPlayerShipDefinition(id) : null;
  if (!ship) throw new Error('Unknown hull');
  const weaponFamilies = SHIP_COMPONENT_CATALOG.weapon ?? [];
  return {
    ...hullSummary(ship),
    hullGeometry: ship.sprite.hardpoints.hull,
    shieldGeometry: ship.sprite.hardpoints.shield,
    mounts: shipActiveCombatWeaponMounts(ship).map(({ slotIndex, facing, arcDegrees }) => ({
      slotIndex,
      facing,
      arcDegrees,
      families: [
        ...new Set(
          weaponFamilies
            .filter((part) => part.weapon && fitsWeaponHardpoint(ship, slotIndex, part.weapon))
            .map((part) => part.weapon!.family)
        ),
      ],
    })),
  };
}

function crewSummary(member: CrewDefinition) {
  const { piloting, sensors, weapons, engineering } = member.skills;
  return {
    id: member.id,
    name: member.name,
    piloting,
    sensors,
    weapons,
    engineering,
    combatSkills: member.combatSkills,
  };
}

function weaponTravel(part: { weapon?: ShipWeaponProfile }) {
  if (!part.weapon) return {};
  const kind = weaponKind(part.weapon.family);
  if (kind === 'laser' || kind === 'rail') return { kind, instant: true };
  if (kind === 'missile') return { kind, ...missileFlightProfile(part.weapon.family) };
  return { kind, speedMetersPerSecond: projectileSpeed(kind) };
}

function equipment(data: Record<string, unknown>) {
  const category = data.category;
  if (typeof category !== 'string' || !Object.hasOwn(SHIP_COMPONENT_CATALOG, category))
    throw new Error('Unknown equipment category');
  const tier = data.tier;
  if (
    tier !== undefined &&
    (typeof tier !== 'number' || !Number.isInteger(tier) || tier < 1 || tier > MAX_COMPONENT_TIER)
  )
    throw new Error('Invalid equipment tier');
  const parts = SHIP_COMPONENT_CATALOG[category as ShipComponentType] ?? [];
  const filtered = parts.filter(
    (part) =>
      (tier === undefined || part.tier === tier) &&
      (data.family === undefined || part.weapon?.family === data.family)
  );
  return page(
    filtered.map((part) => ({
      ...part,
      ...(part.weapon
        ? { nativeDamage: nativeWeaponDamage(part), travel: weaponTravel(part) }
        : {}),
      ...(part.mine ? { nativeDamage: nativeMineDamage(part.mine) } : {}),
    })),
    data.offset
  );
}

function summarizeLoadout(draft: DuelDraft) {
  const ship = getPlayerShipDefinition(draft.shipId)!;
  const setup = duelCombatant(0, draft, ship);
  const {
    shieldHp,
    hullHp,
    armor,
    power,
    combatSpeed,
    turnRateRadiansPerSecond,
    accelerationMetersPerSecond2,
    hitChance,
    dodgeChance,
    damageMultiplier,
    criticalChance,
    cycleTimeMultiplier,
    tractorRangeMeters,
    tractorCanManipulateObjects,
    sensorTier,
    sensorRangeMeters,
    sensorCrewSkill,
  } = setup;
  return {
    draft,
    refitTargets: fleetAiRefitTargets(draft),
    cost: fleetDraftCost(draft),
    shieldHp,
    hullHp,
    armor,
    power,
    combatSpeed,
    turnRateRadiansPerSecond,
    accelerationMetersPerSecond2,
    hitChance,
    dodgeChance,
    damageMultiplier,
    criticalChance,
    cycleTimeMultiplier,
    tractorRangeMeters,
    tractorCanManipulateObjects,
    sensorTier,
    sensorRangeMeters,
    sensorCrewSkill,
    mineCount: setup.mines?.length ?? 0,
    mineDamage: setup.mines?.map((mine) => ({ id: mine.id, ...nativeMineDamage(mine) })),
    weapons: setup.weapons.map((part, index) => ({
      id: part.id,
      nativeDamage: nativeWeaponDamage(part),
      rangeMeters: part.weapon?.rangeMeters,
      cooldownSeconds: part.weapon?.cooldownSeconds,
      effectiveSingleWeaponCycleSeconds: part.weapon
        ? effectiveWeaponCycleSeconds(part.weapon, cycleTimeMultiplier)
        : null,
      travel: weaponTravel(part),
      arcDegrees: Math.min(
        part.weapon?.arcDegrees ?? 360,
        setup.weaponMounts?.[index]?.arcDegrees ?? 360
      ),
      facing: setup.weaponMounts?.[index]?.facing,
    })),
    // Idealized measurements using the shared flight primitives, not combat predictions.
    flightBench: previewFleetFlight({
      combatSpeed: combatSpeed!,
      turnRateRadiansPerSecond: turnRateRadiansPerSecond!,
      accelerationMetersPerSecond2: accelerationMetersPerSecond2!,
    }),
  };
}

function refitOptions(data: Record<string, unknown>, context: FleetPlanContext) {
  const fleet = parseFleetBridgeTeam(data.fleet, context.budget);
  const index = data.shipIndex;
  if (typeof index !== 'number' || !Number.isInteger(index) || !fleet[index])
    throw new Error('Unknown fleet ship');
  const draft = fleet[index]!;
  const cap = context.budget - fleetTeamCost(fleet) + fleetDraftCost(draft);
  return fleetAiRefitDrafts(draft, data.category, data.slot, cap)
    .map(({ id, name, draft: next }) => ({ id, name, ...summarizeLoadout(next) }))
    .filter(({ power }) => power && power.combat <= power.output);
}

export function readFleetPlanning(payload: unknown, context: FleetPlanContext): unknown {
  const data = record(payload);
  switch (data.action) {
    case 'context':
      return {
        version: 2,
        budget: context.budget,
        map: DUEL_MAPS.find((map) => map.id === context.map),
        mapSizeMeters: [COMBAT_MAP_WIDTH, COMBAT_MAP_HEIGHT],
        team: 'b',
        maximumShips: MAX_BUDGET_FLEET_SIZE,
        opponent: 'hidden',
        upgradeStages: SHIP_UPGRADE_RULES,
        minesPerSlot: MINES_PER_SLOT,
        shipFireControlCadenceSeconds: FIRE_CONTROL_CADENCE_SECONDS,
        rules: [
          'Hull + fitted equipment cost from the shared fleet budget; reactor/engine are required.',
          'Shield damage and hull damage differ; nativeDamage is the actual combat damage before modifiers.',
          'Weapon mount compatibility, firing arcs, range, cooldowns, crew, clear line of sight and power matter.',
          'Combat energy can exceed reactor output: warning and power faults, not a second budget.',
          'Armor protection is directional. Movement is inertial: heading and velocity can differ.',
          'Mine detection depends on sensors and stealth; industrial mining/salvage tractors can manipulate objects.',
          'Map kind is known; exact randomized layout and opponent fleet are not revealed before combat.',
          'All candidate ships are resolved with the existing PvP combat and price formulas.',
          'Select upgradeStage 1–3; MK max is stage × 3, hull module unlocked at 2, armor at 3; mine slots equal stage. Upgrade prices are included in previews.',
        ],
        equipmentCategories: Object.keys(SHIP_COMPONENT_CATALOG),
      };
    case 'candidates':
      return fleetAiCandidateDrafts(context.budget).map(({ profile, draft }) => ({
        profile,
        ...summarizeLoadout(parseFleetBridgeTeam([draft], context.budget)[0]!),
      }));
    case 'refit-options':
      return refitOptions(data, context);
    case 'hulls':
      return page(getPlayerShipDefinitions().map(hullSummary), data.offset, 12);
    case 'hull':
      return hullDetails(data.shipId);
    case 'crew':
      return page(crewDefinitions.map(crewSummary), data.offset);
    case 'crew_detail': {
      const member = typeof data.crewId === 'string' ? crewDefinitionById(data.crewId) : null;
      if (!member) throw new Error('Unknown crew');
      return crewSummary(member);
    }
    case 'equipment':
      return equipment(data);
    case 'preview': {
      const [draft] = parseFleetBridgeTeam([data.draft], context.budget);
      return summarizeLoadout(draft!);
    }
    default:
      throw new Error('Unsupported planning query');
  }
}

export function stageAiFleet(payload: unknown, context: FleetPlanContext) {
  const data = record(payload);
  if (data.budget !== context.budget || data.map !== context.map)
    throw new Error('Lobby budget or map changed; plan again');
  if (typeof data.planId !== 'string' || !/^[a-f0-9-]{36}$/i.test(data.planId))
    throw new Error('Invalid plan ID');
  const drafts = parseFleetBridgeTeam(data.fleet, context.budget);
  return { planId: data.planId, drafts, cost: fleetTeamCost(drafts) };
}

export function fleetPlanFingerprint(drafts: readonly DuelDraft[], context: FleetPlanContext) {
  return JSON.stringify({ drafts, budget: context.budget, map: context.map });
}

function validatePlanningContext(options: {
  context(): FleetPlanContext;
  active(): boolean;
  experimental(): boolean;
}) {
  if (options.active()) throw new Error('Return to the lobby before planning');
  if (options.experimental())
    throw new Error('Reset weapon balance experiments before AI planning');
  const context = options.context();
  if (
    !Number.isSafeInteger(context.budget) ||
    context.budget <= 0 ||
    !DUEL_MAPS.some((map) => map.id === context.map)
  )
    throw new Error('Invalid match budget or map');
  return context;
}

export type FleetAiStatus = 'WAITING' | 'PLANNING' | 'VALIDATING' | 'READY' | 'ERROR';

interface FleetPlanningOptions {
  context(): FleetPlanContext;
  active(): boolean;
  experimental(): boolean;
  drafts(): readonly DuelDraft[];
  configuration?(): unknown;
  replace(drafts: DuelDraft[]): void;
}

function createPlanningSession(options: FleetPlanningOptions) {
  const state = {
    phase: 'WAITING' as FleetAiStatus,
    planId: null as string | null,
    sessionId: null as string | null,
    fingerprint: null as string | null,
    error: null as string | null,
  };
  const currentFingerprint = () =>
    JSON.stringify([
      fleetPlanFingerprint(options.drafts(), options.context()),
      options.configuration?.(),
    ]);
  function clear() {
    state.phase = 'WAITING';
    state.planId = null;
    state.sessionId = null;
    state.fingerprint = null;
    state.error = null;
  }
  function status() {
    if (
      state.phase !== 'VALIDATING' &&
      state.fingerprint !== null &&
      (options.experimental() || state.fingerprint !== currentFingerprint())
    )
      clear();
    return {
      status: state.phase,
      planId: state.planId,
      error: state.error,
      optimizing: state.phase === 'READY' && state.sessionId !== null,
    };
  }
  function fail(message: string) {
    state.phase = state.phase === 'READY' ? 'READY' : 'ERROR';
    state.sessionId = null;
    state.error = message;
  }
  return { state, currentFingerprint, clear, status, fail };
}

/** A transient planning session bound to the exact lobby configuration. */
export function createFleetAiPlanning(options: FleetPlanningOptions) {
  const { state, currentFingerprint, clear, status, fail } = createPlanningSession(options);
  return {
    status,
    stop() {
      if (status().status === 'READY') state.sessionId = null;
      else clear();
    },
    begin(payload: unknown) {
      const data = record(payload);
      validatePlanningContext(options);
      if (typeof data.planId !== 'string' || !/^[a-f0-9-]{36}$/i.test(data.planId))
        throw new Error('Invalid plan ID');
      status();
      if (state.sessionId !== null) throw new Error('AI planning already in progress');
      state.planId = data.planId;
      state.sessionId = data.planId;
      state.fingerprint = currentFingerprint();
      state.phase = 'PLANNING';
      state.error = null;
      return status();
    },
    fail(payload: unknown) {
      const data = record(payload);
      status();
      if (state.sessionId !== null && state.sessionId === data.planId) {
        fail(typeof data.error === 'string' ? data.error.slice(0, 250) : 'AI planning failed');
      }
      return status();
    },
    read(payload: unknown) {
      const data = record(payload);
      if (data.action === 'session-status') {
        status();
        return {
          open: !options.active() && state.sessionId !== null && state.sessionId === data.planId,
        };
      }
      return readFleetPlanning(payload, validatePlanningContext(options));
    },
    finish(payload: unknown) {
      const data = record(payload);
      status();
      if (state.sessionId !== null && state.sessionId === data.planId) state.sessionId = null;
      return status();
    },
    submit(payload: unknown) {
      const data = record(payload);
      const current = status();
      if (
        state.sessionId === null ||
        state.sessionId !== (data.sessionId ?? data.planId) ||
        (current.status !== 'PLANNING' && current.status !== 'READY')
      )
        throw new Error('No matching AI planning session; plan again');
      state.phase = 'VALIDATING';
      try {
        const context = validatePlanningContext(options);
        const staged = stageAiFleet(payload, context);
        options.replace(staged.drafts);
        state.fingerprint = currentFingerprint();
        state.phase = 'READY';
        state.planId = staged.planId;
        if (data.continuing !== true) state.sessionId = null;
        state.error = null;
        return {
          status: 'READY',
          planId: staged.planId,
          cost: staged.cost,
          fleet: structuredClone(options.drafts()),
        };
      } catch (cause) {
        state.phase = current.status;
        fail(cause instanceof Error ? cause.message : String(cause));
        throw cause;
      }
    },
    tagForLaunch(): FleetPlanTag | undefined {
      const current = status();
      if (current.status !== 'READY' || !current.planId) return undefined;
      return {
        planId: current.planId,
        battleId: crypto.randomUUID(),
        budget: options.context().budget,
      };
    },
    clear,
  };
}

export function isAiFleetSubmission(payload: unknown): boolean {
  return Boolean(
    payload &&
    typeof payload === 'object' &&
    (payload as Record<string, unknown>).action === 'submit-ai-fleet'
  );
}
