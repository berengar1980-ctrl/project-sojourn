import { SHIP_UPGRADE_RULES } from '../../data/ships/ship-upgrade-rules';
import { SHIP_COMPONENT_CATALOG } from '../../data/ships/ship-component-catalog';
import { crewDefinitions } from '../../data/crew/crew-definitions';
import { getPlayerShipDefinitions } from '../../systems/ships';
import { shipPurchasePrice } from '../../systems/ships/ship-ownership-service';
import { DUEL_MAPS } from '../../systems/combat/duel-arena-presets';
import { nativeWeaponDamage } from '../../systems/combat/combat-native-damage';

export function aiBridgeCatalog() {
  return {
    ships: getPlayerShipDefinitions().map((ship) => ({ ...ship, price: shipPurchasePrice(ship) })),
    upgradeStages: SHIP_UPGRADE_RULES,
    components: SHIP_COMPONENT_CATALOG,
    nativeWeapons: (SHIP_COMPONENT_CATALOG.weapon ?? []).map((weapon) => ({
      id: weapon.id,
      ...nativeWeaponDamage(weapon),
    })),
    crew: crewDefinitions,
    maps: DUEL_MAPS,
  };
}
