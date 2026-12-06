import type { DepotDeliveryQuote } from '../core/logistics-depot';
import { depotTransferReady, isLogisticsDepotId } from '../core/logistics-depot';
import type { SalvageSceneOptions } from './game-controller-salvage-types';
import type { SalvageLocalSpaceService } from '../systems/salvage/salvage-local-space-service';

export function handleDepotUnload(
  options: SalvageSceneOptions,
  service: SalvageLocalSpaceService,
  targetId: string
): boolean {
  if (!isLogisticsDepotId(targetId)) return false;
  const snapshot = service.getSnapshot();
  const depot = snapshot.field.wrecks.find((wreck) => wreck.id === targetId);
  if (
    !options.depotTrade ||
    options.location.id !== targetId ||
    snapshot.selectedWreckId !== targetId ||
    !depot ||
    !depotTransferReady(snapshot.ship, depot) ||
    snapshot.phase !== 'idle' ||
    options.isCombatActive?.()
  ) {
    return true;
  }
  const result = options.depotTrade.unload(snapshot.cargoCapacityTons);
  options.log.write(depotResultText(result));
  return true;
}

function depotResultText(result: DepotDeliveryQuote | null): string {
  if (!result) return 'DEPOT > KEIN UMSCHLAG VERFÜGBAR';
  if (result.action === 'register') return 'DEPOT > BEWERBUNG REGISTRIERT';
  if (result.action === 'pickup') return 'DEPOT > ' + result.quantity + ' t ÜBERNOMMEN';
  if (result.action === 'repay') return 'DEPOT > WARENKOSTEN BEGLICHEN · ' + result.payout + ' CR';
  return 'DEPOT > ' + result.quantity + ' t ABGELADEN · +' + result.payout + ' CR';
}
