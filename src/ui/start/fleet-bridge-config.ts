import { isShipUpgradeStage } from '../../data/ships/ship-upgrade-rules';
import { DUEL_MAPS, type DuelMapKind } from '../../systems/combat/duel-arena-presets';
import {
  getPlayerShipDefinition,
  getShipComponent,
  shipActiveCombatWeaponMounts,
} from '../../systems/ships';
import { fleetBudgetError, fleetTeamError, type FleetBudgetTeams } from './fleet-budget-roster';
import type { DuelDraft } from './duel-combatant-setup';
import type { NativeDuelShip } from '../../systems/combat/native-fleet-ship-types';
import { nativeWeaponDamage } from '../../systems/combat/combat-native-damage';

export interface WeaponTuning {
  readonly weaponId: string;
  readonly shieldDamageMultiplier: number;
  readonly hullDamageMultiplier: number;
  readonly rangeMultiplier: number;
  readonly cooldownMultiplier: number;
}
export interface FleetBridgeSetup {
  readonly budget: number;
  readonly map: DuelMapKind;
  readonly teams: FleetBudgetTeams;
  readonly seed: number | null;
  readonly weaponTuning: readonly WeaponTuning[];
}
const COMPONENT_KEYS = [
  'engineId',
  'armorId',
  'reactorId',
  'shieldId',
  'hullId',
  'sensorId',
  'tractorId',
  'miningId',
  'salvageId',
  'cargoId',
] as const;
function record(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Expected object');
  return value as Record<string, unknown>;
}
function identifier(value: unknown): string {
  if (typeof value !== 'string' || value.length > 128 || !/^[a-zA-Z0-9_-]*$/.test(value)) {
    throw new Error('Invalid component identifier');
  }
  return value;
}
function identifiers(value: unknown, limit: number): string[] {
  if (!Array.isArray(value) || value.length > limit) throw new Error('Invalid component list');
  return value.map((id) => (id === null ? '' : identifier(id)));
}
function draft(value: unknown): DuelDraft {
  const data = record(value);
  const shipId = identifier(data.shipId);
  const ship = getPlayerShipDefinition(shipId);
  if (!ship) throw new Error('Unknown hull: ' + shipId);
  const mounts = shipActiveCombatWeaponMounts(ship);
  const slots = Math.max(0, ...mounts.map((mount) => mount.slotIndex + 1));
  const supplied = identifiers(data.weapons, slots);
  const upgradeStage = data.upgradeStage ?? 1;
  if (!isShipUpgradeStage(upgradeStage)) throw new Error('Invalid ship upgrade stage');
  const result: DuelDraft = {
    upgradeStage,
    shipId,
    crewId: identifier(data.crewId),
    weapons: Array.from({ length: slots }, (_, index) => supplied[index] ?? ''),
    mines: identifiers(data.mines, 3),
  };
  for (const key of COMPONENT_KEYS) {
    if (data[key] !== undefined) result[key] = identifier(data[key]);
  }
  if (result.reactorId === '' || result.engineId === '')
    throw new Error('Reactor and engine required');
  return result;
}
export function parseFleetBridgeTeam(value: unknown, budget?: number): DuelDraft[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 6)
    throw new Error('1–6 ships per team required');
  const drafts = value.map(draft);
  if (budget !== undefined) {
    const error = fleetTeamError(drafts, budget);
    if (error) throw new Error(error);
  }
  return drafts;
}
function multiplier(value: unknown): number {
  if (value === undefined) return 1;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0.1 || value > 3) {
    throw new Error('Tuning multiplier must be 0.1–3');
  }
  return value;
}
function tuning(value: unknown): WeaponTuning[] {
  if (!Array.isArray(value) || value.length > 100) throw new Error('Invalid weapon tuning list');
  const result = value.map((entry) => {
    const data = record(entry);
    const weaponId = identifier(data.weaponId);
    if (!getShipComponent('weapon', weaponId)?.weapon)
      throw new Error('Unknown weapon: ' + weaponId);
    return {
      weaponId,
      shieldDamageMultiplier: multiplier(data.shieldDamageMultiplier),
      hullDamageMultiplier: multiplier(data.hullDamageMultiplier),
      rangeMultiplier: multiplier(data.rangeMultiplier),
      cooldownMultiplier: multiplier(data.cooldownMultiplier),
    };
  });
  if (new Set(result.map((entry) => entry.weaponId)).size !== result.length)
    throw new Error('Duplicate weapon tuning');
  return result;
}

/** Stage and validate a full settings transaction before changing the lobby. */
export function parseFleetBridgeSetup(value: unknown): FleetBridgeSetup {
  const data = record(value);
  if (typeof data.budget !== 'number' || !Number.isSafeInteger(data.budget) || data.budget <= 0)
    throw new Error('Invalid budget');
  if (!DUEL_MAPS.some((map) => map.id === data.map)) throw new Error('Invalid map');
  if (!Array.isArray(data.teams) || data.teams.length !== 2) throw new Error('Two teams required');
  const teams = [parseFleetBridgeTeam(data.teams[0]), parseFleetBridgeTeam(data.teams[1])] as const;
  const error = fleetBudgetError(teams, data.budget);
  if (error) throw new Error(error);
  const seed = data.seed ?? null;
  if (
    seed !== null &&
    (typeof seed !== 'number' || !Number.isSafeInteger(seed) || seed < 0 || seed > 0x7fffffff)
  )
    throw new Error('Invalid seed');
  return {
    budget: data.budget,
    map: data.map as DuelMapKind,
    teams,
    seed,
    weaponTuning: tuning(data.weaponTuning ?? []),
  };
}

/** Experiment affects only copied PvP setups. Canonical component data and career pricing stay unchanged. */
export function applyFleetWeaponTuning(
  ships: readonly NativeDuelShip[],
  entries: readonly WeaponTuning[]
): NativeDuelShip[] {
  const byId = new Map(entries.map((entry) => [entry.weaponId, entry]));
  return ships.map((ship) => ({
    ...ship,
    setup: {
      ...ship.setup,
      weapons: ship.setup.weapons.map((component) => {
        const change = byId.get(component.id);
        const weapon = component.weapon;
        if (!change || !weapon) return component;
        const damage = nativeWeaponDamage(component);
        return {
          ...component,
          weapon: {
            ...weapon,
            shieldDamage: weapon.shieldDamage * change.shieldDamageMultiplier,
            hullDamage: weapon.hullDamage * change.hullDamageMultiplier,
            combatShieldDamage: damage.shieldDamage * change.shieldDamageMultiplier,
            combatHullDamage: damage.hullDamage * change.hullDamageMultiplier,
            rangeMeters: weapon.rangeMeters * change.rangeMultiplier,
            cooldownSeconds: weapon.cooldownSeconds * change.cooldownMultiplier,
          },
        };
      }),
    },
  }));
}

export function dispatchFleetBridgeCommand(
  payload: unknown,
  actions: {
    configure(setup: unknown): void;
    start(): void;
    pause(): void;
    resume(): void;
    returnToLobby(): void;
  }
): void {
  const command = record(payload);
  switch (command.action) {
    case 'configure':
      actions.configure(command.setup);
      break;
    case 'start':
      actions.start();
      break;
    case 'pause':
      actions.pause();
      break;
    case 'resume':
      actions.resume();
      break;
    case 'return-to-lobby':
      actions.returnToLobby();
      break;
    default:
      throw new Error('Unsupported command');
  }
}
