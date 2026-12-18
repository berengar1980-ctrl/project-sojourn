import { DEFAULT_TEAMS, validateTeamInsignias, type ShipInsignia } from '../../core/ship-insignia';
import type { ShipComponentType } from '../../core/ship-types';
import { crewDefinitions, crewDefinitionById } from '../../data/crew/crew-definitions';
import { SHIP_COMPONENT_CATALOG } from '../../data/ships/ship-component-catalog';
import {
  fitsWeaponHardpoint,
  getPlayerShipDefinition,
  getPlayerShipDefinitions,
  shipActiveCombatWeaponMounts,
} from '../../systems/ships';
import { fleetShipPurchaseCost } from '../../systems/ships/fleet-purchase-budget';
import type { NativeDuelShip } from '../../systems/combat/native-fleet-ship-types';
import { validShipSlotChange } from '../../systems/ships/ship-loadout-service';
import {
  duelCombatant,
  duelInstalledComponents,
  duelShip,
  type DuelDraft,
} from './duel-combatant-setup';

export const MAX_BUDGET_FLEET_SIZE = 6;
export type FleetBudgetTeams = readonly [readonly DuelDraft[], readonly DuelDraft[]];

/** The roster is independent of its future manual, AI, or remote-player author. */
export function newFleetBudgetDraft(): DuelDraft {
  const ship = getPlayerShipDefinitions()[0]!;
  const weapons: string[] = [];
  for (const mount of shipActiveCombatWeaponMounts(ship)) {
    weapons[mount.slotIndex] =
      (SHIP_COMPONENT_CATALOG.weapon ?? []).find(
        (item) =>
          item.tier === 1 && item.weapon && fitsWeaponHardpoint(ship, mount.slotIndex, item.weapon)
      )?.id ?? '';
  }
  return {
    shipId: ship.id,
    weapons,
    mines: [],
    crewId: crewDefinitions[0]!.id,
    reactorId: 'reactor3',
    upgradeStage: 1,
  };
}

export function fleetDraftCost(draft: DuelDraft): number {
  const ship = getPlayerShipDefinition(draft.shipId);
  if (!ship) throw new Error('Unbekanntes Spielerschiff: ' + draft.shipId);
  return fleetShipPurchaseCost(duelShip(draft, ship), duelInstalledComponents(draft));
}

function validateFleetDraft(draft: DuelDraft): void {
  const ship = getPlayerShipDefinition(draft.shipId);
  if (!ship) throw new Error('Unbekanntes Spielerschiff: ' + draft.shipId);
  if (!crewDefinitionById(draft.crewId)) throw new Error('Unbekannte Crew.');
  for (const [type, ids] of Object.entries(duelInstalledComponents(draft))) {
    for (const [slot, id] of ids.entries()) {
      if (id && !validShipSlotChange(duelShip(draft, ship), type as ShipComponentType, slot, id))
        throw new Error('Unzulässiges Modul für diese Ausbaustufe oder Halterung: ' + id);
    }
  }
}

export function fleetTeamCost(drafts: readonly DuelDraft[]): number {
  return drafts.reduce((sum, draft) => sum + fleetDraftCost(draft), 0);
}

/** Independent team validation shared by the manual lobby and AI planning. */
export function fleetTeamError(drafts: readonly DuelDraft[], budget: number): string | null {
  if (!Number.isSafeInteger(budget) || budget <= 0) return 'Bitte ein gültiges Budget eingeben.';
  if (!drafts.length || drafts.length > MAX_BUDGET_FLEET_SIZE)
    return 'Jedes Team braucht 1–6 Schiffe.';
  try {
    drafts.forEach(validateFleetDraft);
    if (fleetTeamCost(drafts) > budget) return 'Budget überschritten.';
  } catch (error) {
    return error instanceof Error ? error.message : 'Ungültige Ausrüstung.';
  }
  return null;
}

export function fleetBudgetError(teams: FleetBudgetTeams, budget: number): string | null {
  for (const [index, team] of teams.entries()) {
    const error = fleetTeamError(team, budget);
    if (error === 'Budget überschritten.')
      return 'Team ' + (index + 1) + ' überschreitet das Budget.';
    if (error) return error;
  }
  return null;
}

/** Unique instances, not hull model IDs. The native fleet owns the live team relationship. */
export function prepareBudgetFleet(
  teams: FleetBudgetTeams,
  budget: number,
  insignias: readonly [ShipInsignia, ShipInsignia] = DEFAULT_TEAMS
): NativeDuelShip[] {
  const error = fleetBudgetError(teams, budget);
  if (error) throw new Error(error);
  const marks = validateTeamInsignias(insignias);
  return teams.flatMap((drafts, teamIndex) => {
    const team = teamIndex === 0 ? 'a' : 'b';
    return drafts.map((draft, index) => {
      const ship = getPlayerShipDefinition(draft.shipId)!;
      const id = 'team-' + team + '-' + (index + 1);
      const setup = {
        ...duelCombatant(index, draft, ship),
        id,
        insignia: marks[teamIndex]!,
        name: 'Team ' + (teamIndex + 1) + ' · ' + (index + 1) + ' · ' + ship.name,
      };
      return { id, team, setup };
    });
  });
}
