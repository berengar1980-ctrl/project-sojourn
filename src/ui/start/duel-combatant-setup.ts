import {
  combatEquippedMines,
  combatEquippedWeapons,
  combatWeaponMounts,
} from '../../systems/combat/combat-loadout-mounts';
import { resolveShipCombatProfile, type ShipDefinition } from '../../systems/ships';
import { createCombatShieldGeometry, type StrategicCombatantSetup } from '../../systems/combat';
import { boardingCrewUnits, shipCrewFromCaptain } from '../../systems/combat/combat-boarding-crew';
import { crewDefinitionById } from '../../data/crew/crew-definitions';

import { campaignCombatPreset, campaignPresetIsDrone } from './campaign-combat-preset';
import { npcCombatant } from '../../systems/combat/npc-combatant-setup';

export interface DuelDraft {
  campaignNpcId?: string;
  shipId: string;
  weapons: string[];
  mines: string[];
  crewId: string;
  engineId?: string;
  armorId?: string;
  reactorId?: string;
  shieldId?: string;
  hullId?: string;
  sensorId?: string;
  tractorId?: string;
  miningId?: string;
  salvageId?: string;
  cargoId?: string;
}

/** Test loadouts use one Mk I module of each mine family. */
export function defaultPvpMines(): string[] {
  return ['mine-ion-1', 'mine-shaped-charge-1', 'mine-hunter-1'];
}

export function createDefaultDuelDrafts(
  crewIds: readonly [string, string]
): [DuelDraft, DuelDraft] {
  return [
    {
      shipId: 'patrol-60m-player-01',
      weapons: [
        'weapon-railgun-1',
        'weapon-ion-cannon-1',
        'weapon-ion-cannon-1',
        'weapon-ion-laser-1',
        'weapon-ion-laser-1',
        'weapon-railgun-1',
      ],
      mines: defaultPvpMines(),
      crewId: crewIds[0],
      reactorId: 'reactor6',
      engineId: 'engine1',
      shieldId: 'shield1',
      hullId: 'hull1',
      armorId: 'armor-front-6',
      sensorId: 'sensor1',
      tractorId: 'tractor1',
    },
    {
      shipId: 'patrol-60m-player-02',
      weapons: [
        'weapon-front-repeater-1',
        'weapon-plasma-battery-1',
        'weapon-plasma-battery-1',
        'weapon-ion-laser-1',
        'weapon-ion-laser-1',
        'weapon-front-repeater-1',
      ],
      mines: defaultPvpMines(),
      crewId: crewIds[1],
      reactorId: 'reactor6',
      engineId: 'engine1',
      shieldId: 'shield1',
      hullId: 'hull1',
      armorId: 'armor-all-6',
      sensorId: 'sensor1',
      tractorId: 'tractor1',
    },
  ];
}

/** A single canonical installed loadout powers both the UI readout and combat. */
export function duelInstalledComponents(draft: DuelDraft) {
  const one = (id: string | undefined): string[] => (id ? [id] : []);
  return {
    reactor: one(draft.reactorId ?? 'reactor1'),
    engine: one(draft.engineId ?? 'engine1'),
    shield: one(draft.shieldId ?? 'shield1'),
    hull: one(draft.hullId ?? 'hull1'),
    armor: one(draft.armorId),
    sensor: one(draft.sensorId ?? 'sensor1'),
    tractor: one(draft.tractorId ?? 'tractor1'),
    mining: one(draft.miningId),
    salvage: one(draft.salvageId),
    cargo: one(draft.cargoId),
    weapon: draft.weapons.filter((id) => !!id),
    mine: draft.mines.filter((id) => !!id),
  };
}

export function duelCombatant(
  index: number,
  draft: DuelDraft,
  ship: ShipDefinition
): StrategicCombatantSetup {
  if (draft.campaignNpcId) {
    const npc = campaignCombatPreset(draft.campaignNpcId);
    npc.installedComponents = { ...npc.installedComponents, mine: [...draft.mines] };
    const id = (campaignPresetIsDrone(npc) ? 'security-drone:' : '') + 'duelist-' + index;
    const setup = npcCombatant({ ...npc, id });
    if (!setup) throw new Error('Missing campaign combatant: ' + npc.shipId);
    return setup;
  }
  const points = ship.sprite.hardpoints;
  const equipped = combatEquippedWeapons(ship, draft.weapons);
  const mounts = combatWeaponMounts(ship, equipped);
  const crew = crewDefinitionById(draft.crewId);
  const installed = duelInstalledComponents(draft);
  const profile = resolveShipCombatProfile(ship, installed, {
    piloting: crew?.skills.piloting ?? 50,
    sensors: crew?.skills.sensors ?? 50,
    weapons: crew?.skills.weapons ?? 50,
    engineering: crew?.skills.engineering ?? 50,
  });
  return {
    id: 'duelist-' + index,
    ...(crew ? { boardingCrew: boardingCrewUnits(shipCrewFromCaptain(ship, crew)) } : {}),
    name: 'Spieler ' + (index + 1) + ' · ' + ship.name,
    shipId: ship.id,
    nominalLengthMeters: ship.nominalLengthMeters,
    shieldHp: profile.shieldMaxHp,
    shieldGeometry: createCombatShieldGeometry(points, ship.nominalLengthMeters),
    hullHp: profile.hullMaxHp,
    ...(profile.armor ? { armor: profile.armor } : {}),
    weapons: equipped.map((entry) => entry.component),
    mines: combatEquippedMines(installed.mine),
    weaponMounts: mounts,
    hitChance: profile.hitChance,
    dodgeChance: profile.dodgeChance,
    damageMultiplier: profile.damageMultiplier,
    criticalChance: profile.criticalChance,
    cycleTimeMultiplier: profile.cycleTimeMultiplier,
    preferredTactic: 'fight',
    combatSpeed: profile.combatSpeed,
    turnRateRadiansPerSecond: profile.turnRateRadiansPerSecond,
    accelerationMetersPerSecond2: profile.accelerationMetersPerSecond2,
    tractorRangeMeters: profile.tractorRangeMeters,
    power: profile.power,
    sensorTier: profile.sensorTier,
    sensorCrewSkill: profile.sensorCrewSkill,
    sensorRangeMeters: profile.sensorRangeMeters,
    sensorRangeMultiplier: profile.sensorRangeMultiplier,
    tractorCanManipulateObjects: profile.tractorCanManipulateObjects,
    aiControlled: true,
    aiAggression: 90,
  };
}
