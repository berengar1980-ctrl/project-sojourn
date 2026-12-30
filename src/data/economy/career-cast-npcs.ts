import { CAREER_CAST, CAREER_STARTER_SHIP_ID } from '../../core/career-cast';
import type { PortraitId } from '../../core/player-profile';
import type { SectorNpcState } from '../../core/npc-types';
import { playerVariantShips } from '../ships/player-variant-ships';
import { getShipRoleProfile } from '../ships/ship-role-profiles';
import { assignNpcCrew } from '../crew/npc-crew';

/** Only the actual career adds these actors; simulation fixtures keep their original population. */
export function createCareerCastNpcs(selectedPortraitId?: PortraitId): SectorNpcState[] {
  const ship = playerVariantShips.find((definition) => definition.id === CAREER_STARTER_SHIP_ID)!;
  const profile = getShipRoleProfile(ship.role);
  return CAREER_CAST.filter((entry) => entry.portraitId !== selectedPortraitId).map((entry) =>
    assignNpcCrew(
      {
        id: entry.id,
        name: entry.captainName,
        homePortId: entry.homePortId,
        locationId: entry.homePortId,
        role: 'trader',
        job: 'freighter',
        shipId: ship.id,
        credits: 3000000,
        cargo: {},
        cargoCapacity: ship.cargoCapacityTons,
        normalCargoCapacity: ship.cargoCapacityTons,
        marketIntel: {},
        workResourceIds: [],
        fuel: profile.fuelCapacity,
        fuelCapacity: profile.fuelCapacity,
        fuelUse: profile.fuelUse,
        hullHp: profile.hullPoints,
        hullMaxHp: profile.hullPoints,
        factionId: 'civilian',
        aggression: entry.job === 'patrol' ? 85 : 35,
        workRiskPreference: 'safe',
        activityId: 'dock',
        activity: 'Karrierestart · Liegezeit',
        successfulRuns: 0,
      },
      ship
    )
  );
}
