import { depotTransferReady, isLogisticsDepotId } from '../../core/logistics-depot';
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
  ui.meta.textContent = quote
    ? 'BESTAND ' + quote.stock + ' t · ANKAUF ' + quote.quantity + ' t / ' + quote.payout + ' CR'
    : 'UMSCHLAGPUNKT';
  ui.inspectButton.hidden = false;
  ui.inspectButton.textContent = inRange ? 'ABLADEN' : 'DEPOT ANFLIEGEN';
  ui.inspectButton.disabled =
    model.phase !== 'idle' ||
    model.combat !== null ||
    (inRange && (!quote?.eligible || !quote.quantity));
  ui.inspectButton.title =
    inRange && !quote?.eligible ? 'Ladungsübernahme noch nicht verfügbar' : '';
}

export function activateDepotContact(
  model: SalvageSpaceViewModel,
  options: SalvageSpacePanelOptions
): boolean {
  const wreck = model.selectedWreck;
  if (!wreck || !isLogisticsDepotId(wreck.id)) return false;
  if (model.combat || model.phase !== 'idle') return true;
  if (depotTransferReady(model.ship, wreck)) {
    if (model.depotDelivery?.eligible && model.depotDelivery.quantity > 0)
      options.onInspect(wreck.id);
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
