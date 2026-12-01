import type { ShipDefinition } from '../core/ship-types';
import type { NavigationService } from '../systems/navigation';
import { getPlayerShipDefinitions } from '../systems/ships';
import { createShipTestSwitcher, type ShipTestSwitcher } from '../ui/dev/ship-test-switcher';

export type { ShipTestSwitcher } from '../ui/dev/ship-test-switcher';

export function createControllerShipSwitcher(
  root: HTMLElement,
  activeShip: ShipDefinition,
  navigation: NavigationService,
  onSwitch: (ship: ShipDefinition) => void
): ShipTestSwitcher {
  return createShipTestSwitcher({
    root,
    ships: getPlayerShipDefinitions(),
    activeShipId: activeShip.id,
    disabled: navigation.getSnapshot().isTravelling,
    onSelect: (shipId) => {
      const nextShip = getPlayerShipDefinitions().find((ship) => ship.id === shipId);
      if (!nextShip || nextShip.id === activeShip.id) return;
      // The scene switch computes fitted engine and crew values atomically.
      onSwitch(nextShip);
    },
  });
}
