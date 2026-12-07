import {
  DEPOT_TRANSFER_SECONDS,
  depotTransferReady,
  isLogisticsDepotId,
  type DepotDeliveryQuote,
} from '../../core/logistics-depot';
import type { SalvageSpaceViewModel } from '../../features/salvage/salvage-space-view-model';
import { workPointFromDirection } from '../../systems/local-space/local-space-work-geometry';
import type { SalvageControls, SalvageSpacePanelOptions } from './salvage-space-panel-controls';

type SelectedWreck = NonNullable<SalvageSpaceViewModel['selectedWreck']>;

export function showLogisticsDepot(
  model: SalvageSpaceViewModel,
  ui: SalvageControls,
  wreck: SelectedWreck
): void {
  const kind = ui.card.querySelector<HTMLElement>('.local-selection-kind');
  if (kind) kind.textContent = 'LOGISTIKDEPOT';
  const quote = model.depotDelivery;
  const inRange = depotTransferReady(model.ship, wreck);
  ui.name.textContent = wreck.name;
  ui.integrity.style.width = '100%';
  ui.meta.textContent = depotTransferStatus(model) ?? depotStatus(quote);
  ui.inspectButton.hidden = false;
  ui.inspectButton.textContent = inRange ? depotAction(quote) : 'DEPOT ANFLIEGEN';
  ui.inspectButton.disabled =
    Boolean(model.depotTransfer) ||
    model.phase !== 'idle' ||
    model.combat !== null ||
    (inRange && !depotActionAvailable(quote));
  ui.inspectButton.title = inRange && !depotActionAvailable(quote) ? (quote?.status ?? '') : '';
}

export function activateDepotContact(
  model: SalvageSpaceViewModel,
  options: SalvageSpacePanelOptions
): boolean {
  const wreck = model.selectedWreck;
  if (!wreck || !isLogisticsDepotId(wreck.id)) return false;
  if (model.combat || model.depotTransfer || model.phase !== 'idle') return true;
  if (depotTransferReady(model.ship, wreck)) {
    if (depotActionAvailable(model.depotDelivery)) options.onInspect(wreck.id);
  } else {
    options.onNavigate(
      workPointFromDirection(wreck.position, wreck.radius, 105, {
        x: model.ship.position.x - wreck.position.x,
        y: model.ship.position.y - wreck.position.y,
      })
    );
  }
  return true;
}

export function depotTransferStatus(model: SalvageSpaceViewModel): string | undefined {
  const transfer = model.depotTransfer;
  if (!transfer) return model.depotTransferMessage;
  const action = transfer.pickup ? 'LADUNG WIRD ÜBERNOMMEN' : 'FRACHT WIRD ABGELADEN';
  const remaining = (1 - transfer.progress) * DEPOT_TRANSFER_SECONDS;
  return action + ' · ' + remaining.toFixed(1) + ' s';
}

function depotActionAvailable(quote: DepotDeliveryQuote | undefined): boolean {
  return Boolean(quote?.eligible && (quote.action || quote.quantity > 0));
}

function depotAction(quote: DepotDeliveryQuote | undefined): string {
  if (quote?.action === 'register') return quote.status ?? 'KONZESSION BEANTRAGEN';
  if (quote?.action === 'pickup') return 'LADUNG ÜBERNEHMEN';
  if (quote?.action === 'repay') return 'WARENKOSTEN BEGLEICHEN';
  return 'ABLADEN';
}

function depotStatus(quote: DepotDeliveryQuote | undefined): string {
  if (!quote) return 'UMSCHLAGPUNKT';
  const base = 'BESTAND ' + quote.stock + ' t';
  if (quote.status) {
    return [
      base,
      quote.status,
      quote.remaining === undefined ? '' : 'ENTNAHMEN ' + quote.remaining + '/3',
      quote.quantity ? quote.quantity + ' t' : '',
      quote.action === 'pickup' ? 'KAUFPREIS ' + (quote.cargoCost ?? 0) + ' CR' : '',
      quote.payout < 0 ? Math.abs(quote.payout) + ' CR' : '',
    ]
      .filter(Boolean)
      .join(' · ');
  }
  return base + ' · ANKAUF ' + quote.quantity + ' t / ' + quote.payout + ' CR';
}
