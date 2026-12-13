import type { ShipDefinition } from '../core/ship-types';
import type { NavigationService } from '../systems/navigation';
import { getPlayerShipDefinition, getPlayerShipDefinitions } from '../systems/ships';
import { createShipTestSwitcher, type ShipTestSwitcher } from '../ui/dev/ship-test-switcher';

export type { ShipTestSwitcher } from '../ui/dev/ship-test-switcher';

export function createControllerShipSwitcher(
  root: HTMLElement,
  activeShip: ShipDefinition,
  navigation: NavigationService,
  onSwitch: (ship: ShipDefinition) => void,
  testLevel = 1,
  onLevel?: (level: number) => void
): ShipTestSwitcher {
  return createShipTestSwitcher({
    root,
    testLevel,
    ...(onLevel && { onLevel }),
    ships: getPlayerShipDefinitions(),
    activeShipId: activeShip.id,
    disabled: navigation.getSnapshot().isTravelling,
    onSelect: (shipId) => {
      const nextShip = getPlayerShipDefinition(shipId);
      if (!nextShip || nextShip.id === activeShip.id) return;
      // The scene switch computes fitted engine and crew values atomically.
      onSwitch(nextShip);
    },
  });
}
