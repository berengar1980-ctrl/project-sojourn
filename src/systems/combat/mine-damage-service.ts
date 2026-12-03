import { resolveLayeredHit } from '../../core/layered-damage';
import { nativeMineDamage } from './combat-native-damage';
import type {
  LayeredDamageResult,
  ShipIntegrityState,
  ShipMineDefinition,
} from '../../core/combat-types';

export function resolveShipMineHit(
  mine: ShipMineDefinition,
  target: ShipIntegrityState
): LayeredDamageResult {
  const damage = nativeMineDamage(mine);
  return resolveLayeredHit(target, damage.shieldDamage, damage.hullDamage);
}
