import { createPlayerProfile } from '../core/player-profile';
import { createShipOwnershipService, starterShipIdForOwnedShips } from '../systems/ships';
import type { ControllerEconomy } from './game-controller-economy';
import type { GameControllerOptions } from './game-controller-types';
import type { ControllerRuntimeState } from './game-controller-runtime-types';

/** Single source of truth for initial player/scene state. */
export function createInitialControllerState(
  options: GameControllerOptions,
  economy: ControllerEconomy
): ControllerRuntimeState {
  const profile = createPlayerProfile(options.playerProfile);
  const starterShipId = options.restoredSession
    ? starterShipIdForOwnedShips(
        options.restoredSession.commerce.ships.ownership.snapshot().ownedShipIds
      )
    : options.ship.id;
  return {
    activeShip: { ...options.ship, ...(profile.insignia ? { insignia: profile.insignia } : {}) },
    starterShipId,
    playerProfile: profile,
    shipOwnership:
      options.restoredSession?.commerce.ships.ownership ??
      createShipOwnershipService(options.ship.id, economy.trade),
    mode: 'star-map',
    simulationPaused: false,
    panels: { star: null, local: null, port: null },
    shipSwitcher: null,
    localSpace: null,
    localNpcMining: null,
    salvageScene: null,
    combatPanel: null,
    boardingPanel: null,
    embeddedCombat: null,
    combatResultPending: false,
    combatReengageSeconds: 0,
    selectedNpcId: null,
    localSpaceSeed: 0,
    salvageSpaceSeed: 0,
    salvageEventFields: new Map(),
    visitCounter: 0,
    previousLocationId: options.navigation.getSnapshot().currentLocationId,
    displayedWorldId: '',
  };
}
