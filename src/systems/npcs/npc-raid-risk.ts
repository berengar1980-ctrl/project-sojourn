import { CAREER_STARTER_SHIP_ID } from '../../core/career-cast';
import type { ShipDefinition } from '../../core/ship-types';
import type { SectorNpcState } from '../../core/npc-types';
import { isSecurityDrone } from '../../core/security-drone';
import { pirateGroupId } from '../../core/pirate-ports';
import { npcAvailableForCombat, protectedFromPirate } from './npc-combat-ai';
import {
  defaultInstalledShipComponents,
  getShipDefinition,
  resolveShipCombatProfile,
} from '../ships';
import { combatEquippedWeapons } from '../combat/combat-loadout-mounts';
import type { StrategicCombatantSetup } from '../combat/strategic-combat-types';
import { npcCombatSkill } from './npc-upgrade-service';

export interface RaidTarget {
  readonly ignored?: boolean;
  readonly strength: number;
  readonly cargoValue: number;
  readonly rival?: boolean;
}

// Small starter vessels are not profitable enough for unsolicited pirate raids.
// This does not grant immunity against attacks the player initiates or customs.
export function ignoredByPirateRaids(ship: Pick<ShipDefinition, 'role'>): boolean {
  return ship.role === 'allrounder';
}

type ThreatProfile = Pick<
  StrategicCombatantSetup,
  | 'hullHp'
  | 'shieldHp'
  | 'armor'
  | 'weapons'
  | 'hitChance'
  | 'dodgeChance'
  | 'damageMultiplier'
  | 'cycleTimeMultiplier'
  | 'combatSpeed'
  | 'turnRateRadiansPerSecond'
>;

/** Estimate relative strength without changing any actual combat parameters. */
export function combatProfileThreat(profile: ThreatProfile): number {
  const armor = profile.armor;
  const mitigation = armor ? (armor.front + armor.rear + armor.port + armor.starboard) / 4 : 0;
  const hull = Math.max(0, profile.hullHp) / Math.max(0.25, 1 - mitigation);
  const durability = hull + Math.max(0, profile.shieldHp);
  const damage = profile.weapons.reduce((sum, component) => {
    const weapon = component.weapon;
    if (!weapon) return sum;
    const shieldDamage = weapon.combatShieldDamage ?? weapon.shieldDamage;
    const hullDamage = weapon.combatHullDamage ?? weapon.hullDamage;
    return sum + (shieldDamage + hullDamage) / (2 * Math.max(0.1, weapon.cooldownSeconds));
  }, 0);
  const effectiveDps =
    (damage * profile.hitChance * profile.damageMultiplier) /
    Math.max(0.1, profile.cycleTimeMultiplier);
  const mobility =
    1 +
    Math.min(0.2, Math.max(0, profile.combatSpeed ?? 0) / 2000) +
    Math.min(0.15, Math.max(0, profile.turnRateRadiansPerSecond ?? 0) / 20) +
    Math.min(0.2, Math.max(0, profile.dodgeChance));
  return durability * (0.65 + Math.sqrt(Math.max(0, effectiveDps)) * 0.15) * mobility;
}

interface CachedThreat {
  readonly signature: string;
  readonly strength: number;
}

const threatCache = new WeakMap<SectorNpcState, CachedThreat>();

/** Reuse the native loadout resolver, without initializing or repairing equipment. */
export function raidCombatStrength(npc: SectorNpcState): number {
  const ship = getShipDefinition(npc.shipId);
  if (!ship) {
    // Standalone synthetic contacts and legacy unknown hulls have no catalog profile.
    const weapons = npc.installedComponents?.weapon?.length;
    const firepower = weapons ?? (npc.pirate || npc.job === 'patrol' ? 2 : 1);
    return Math.max(0, npc.hullHp) * (0.65 + 0.35 * firepower);
  }
  const signature = JSON.stringify([
    npc.shipId,
    npc.hullHp,
    npc.aggression,
    npc.installedComponents,
  ]);
  const cached = threatCache.get(npc);
  if (cached?.signature === signature) return cached.strength;
  const installed = npc.installedComponents ?? defaultInstalledShipComponents(ship);
  const skill = npcCombatSkill(npc);
  const profile = resolveShipCombatProfile(ship, installed, {
    piloting: skill,
    sensors: skill,
    weapons: skill,
  });
  const { armor, ...stats } = profile;
  const strength = combatProfileThreat({
    ...stats,
    ...(armor ? { armor } : {}),
    hullHp: Math.max(0, Math.min(profile.hullMaxHp, npc.hullHp)),
    shieldHp: profile.shieldMaxHp,
    weapons: combatEquippedWeapons(ship, installed.weapon ?? []).map((entry) => entry.component),
  });
  threatCache.set(npc, { signature, strength });
  return strength;
}

export function availableRaidDefender(pirate: SectorNpcState, npc: SectorNpcState): boolean {
  return (
    npc.id !== pirate.id &&
    npc.locationId === pirate.locationId &&
    isSecurityDrone(npc.id) &&
    !npc.travel &&
    npcAvailableForCombat(npc)
  );
}

export function raidTargetScore(
  pirate: SectorNpcState,
  target: RaidTarget,
  securityStrength: number
): number {
  if (target.ignored || !npcAvailableForCombat(pirate)) return 0;
  const own = raidCombatStrength(pirate);
  const advantage = own / Math.max(1, target.strength + securityStrength);
  const riskTolerance = Math.max(0, Math.min(1, pirate.aggression / 100));
  if (advantage < 1.65 - riskTolerance * 0.65 || own <= 0) return 0;
  return advantage * (target.rival ? 0.35 : 0.25 + Math.min(2, target.cargoValue / 20000));
}

export function raidSecurityStrength(
  pirate: SectorNpcState,
  nearby: readonly SectorNpcState[],
  victimId?: string
): number {
  return nearby
    .filter((npc) => npc.id !== victimId && availableRaidDefender(pirate, npc))
    .reduce((sum, npc) => sum + raidCombatStrength(npc), 0);
}

export function raidOpportunity(
  pirate: SectorNpcState,
  victim: SectorNpcState,
  nearby: readonly SectorNpcState[]
): number {
  if (
    victim.shipId === CAREER_STARTER_SHIP_ID ||
    !npcAvailableForCombat(victim) ||
    pirate.id === victim.id ||
    protectedFromPirate(pirate, victim)
  )
    return 0;
  if (victim.pirate && pirateGroupId(victim) === pirateGroupId(pirate)) return 0;
  const intel = victim.marketIntel?.[victim.locationId]?.entries;
  const cargoValue = Object.entries(victim.cargo).reduce(
    (sum, [id, units]) => sum + Math.max(0, units) * (intel?.[id]?.price ?? 100),
    0
  );
  return raidTargetScore(
    pirate,
    { strength: raidCombatStrength(victim), cargoValue, rival: victim.pirate === true },
    raidSecurityStrength(pirate, nearby, victim.id)
  );
}
