import { isLogisticsDepotId } from '../../core/logistics-depot';
import {
  activateDepotContact,
  depotTransferStatus,
  showLogisticsDepot,
} from './logistics-depot-controls';
import {
  bindScanDataToggle,
  updateLongRangeScanButton,
} from '../local-operations/local-operations-hud';
import { SalvageWorkSelector } from './salvage-work-selector';
import { updateCombatGrappleButton } from '../combat/combat-grapple-controls';
import type { CombatTactic } from '../../systems/combat/strategic-combat-service';
import { playerAtLocalExit } from '../map/local-space-exit-gate';

import type { SalvageSpaceViewModel } from '../../features/salvage/salvage-space-view-model';

import { createSystemLogPanel, type SystemLogPanel } from '../system-log/system-log-panel';

import { createSalvageEventPanel } from './salvage-event-panel';
import { renderSectorEvent } from './salvage-sector-event';

import { bindSalvageSpaceInput } from './salvage-space-input';

import { SalvageSpaceRenderer } from './salvage-space-renderer';
import { createEmbeddedCombatDisplay } from '../combat/embedded-combat-hud';
import {
  bindAttackSelectedShip,
  placeAttackTargetButton,
} from '../combat/fleet-attack-target-action';

import {
  type SalvageControls,
  type SalvageSpacePanelOptions,
  createShell,
  controls,
} from './salvage-space-panel-controls';

export interface SalvageSpacePanel {
  update(model: SalvageSpaceViewModel): void;
  destroy(): void;
}

function statusText(model: SalvageSpaceViewModel): string {
  const depotStatus = depotTransferStatus(model);
  if (depotStatus) return depotStatus;
  if (model.longRangeScanProgress !== null) {
    return 'FERNBEREICHSSCAN · ' + Math.round(model.longRangeScanProgress * 100) + ' %';
  }
  if (model.phase === 'navigating') return 'NAVIGATION IM BERGUNGSFELD';
  if (model.phase === 'approaching') {
    const target = model.wrecks.find((wreck) => wreck.isWorkTarget);
    if (
      target?.id.startsWith('event-wreck-salvage-distress-') &&
      model.sectorEvent?.distressStage === 'approach'
    ) {
      return 'ANFLUG FÜR TECHNISCHE DIAGNOSE';
    }
    if (target && !target.inspected) return 'ANFLUG FÜR NAHBEREICHSSCAN';
    return 'ANFLUG AUF BERGUNGSPOSITION';
  }
  if (model.phase === 'inspecting') {
    return 'NAHBEREICHSSCAN · ' + Math.round((model.operationProgress ?? 0) * 100) + ' %';
  }
  if (model.phase === 'diagnosing') {
    return 'TECHNISCHE DIAGNOSE · ' + Math.round((model.operationProgress ?? 0) * 100) + ' %';
  }
  if (model.phase === 'stripping') {
    return 'BERGUNG AKTIV · ' + Math.round((model.operationProgress ?? 0) * 100) + ' %';
  }
  if (model.phase === 'extracting-component') {
    return 'KOMPONENTENEXTRAKTION · ' + Math.round((model.operationProgress ?? 0) * 100) + ' %';
  }
  if (model.salvageEventRecoverySeconds > 0) {
    return 'BERGUNGSTEAM SICHERT SEKTION · ' + model.salvageEventRecoverySeconds.toFixed(1) + ' s';
  }
  return '';
}

function renderCargo(model: SalvageSpaceViewModel, total: HTMLElement, list: HTMLElement): void {
  total.textContent =
    Math.round(model.cargoUsedTons) + ' / ' + Math.round(model.cargoCapacityTons) + ' t';
  list.replaceChildren();
  if (model.cargoResources.length === 0 && model.looseComponents.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'local-cargo-empty';
    empty.textContent = 'LEER';
    list.append(empty);
    return;
  }
  for (const resource of model.cargoResources) {
    const row = document.createElement('div');
    row.className = 'local-cargo-row';
    const name = document.createElement('span');
    const amount = document.createElement('strong');
    name.textContent = resource.name.toUpperCase();
    amount.textContent = Math.round(resource.amount) + ' t';
    row.append(name, amount);
    list.append(row);
  }
  for (const component of model.looseComponents) {
    const row = document.createElement('div');
    row.className = 'local-cargo-row local-cargo-row--component';
    const name = document.createElement('span');
    const amount = document.createElement('strong');
    name.textContent = component.name.toUpperCase();
    amount.textContent = component.cargoTons + ' t · MK ' + component.tier;
    row.append(name, amount);
    list.append(row);
  }
}

type SelectedWreck = NonNullable<SalvageSpaceViewModel['selectedWreck']>;
type SelectedNpc = SalvageSpaceViewModel['npcShips'][number];

function showSalvageNpc(model: SalvageSpaceViewModel, ui: SalvageControls, npc: SelectedNpc): void {
  const kind = ui.card.querySelector<HTMLElement>('.local-selection-kind');
  if (kind) kind.textContent = 'SCHIFF';
  ui.name.textContent = npc.name;
  ui.meta.textContent =
    model.combat && npc.id === model.combat.defender.id
      ? 'GEFECHT · SCHILD ' +
        Math.round(model.combat.defender.shieldHp) +
        ' · HÜLLE ' +
        Math.round(model.combat.defender.hullHp)
      : model.combat
        ? 'GEFECHT · NEUES ZIEL MIT ANGREIFEN BESTÄTIGEN'
        : 'SCHIFF · ' + npc.phase.toUpperCase();
  ui.integrity.style.width = '100%';
  ui.attackButton.hidden = model.ship.hardpoints.weaponMounts?.length === 0;
}

function showSalvageContactHint(model: SalvageSpaceViewModel, ui: SalvageControls): void {
  const kind = ui.card.querySelector<HTMLElement>('.local-selection-kind');
  if (model.rescue) {
    if (kind) kind.textContent = 'NOTRUF // RETTUNGSKAPSEL';
    ui.name.textContent = model.rescue.status;
    ui.meta.textContent = model.rescue.recovered
      ? 'ÜBERGABE AM HAFEN'
      : 'SOS ANFLIEGEN · TRAKTOR GREIFT AUTOMATISCH';
    ui.integrity.style.width = Math.round(model.rescue.progress * 100) + '%';
    return;
  }
  if (model.sectorEvent?.type === 'relics') {
    if (kind) kind.textContent = 'RELIKTJAGD';
    ui.name.textContent = 'FLUGSCHREIBER SUCHEN';
    ui.meta.textContent = 'Kontakt wählen und Nahbereichsscan starten';
    return;
  }
  if (kind) kind.textContent = model.sectorEvent ? 'NOTRUF // HAVARIST' : 'BERGUNG // ZIELAUSWAHL';
  ui.name.textContent = model.sectorEvent ? 'HAVARIST AUSWÄHLEN' : 'WRACK AUSWÄHLEN';
  ui.meta.textContent = '1 · FERNBEREICHSSCAN  2 · KONTAKT WÄHLEN  3 · NAHBEREICHSSCAN';
  ui.integrity.style.width = '0%';
}

function showUninspectedWreck(
  model: SalvageSpaceViewModel,
  ui: SalvageControls,
  wreck: SelectedWreck
): void {
  const contactStatus =
    wreck.scanLevel === 'surveyed' ? 'FERNBEREICHSSCAN · KONTAKT ERFASST' : 'KONTAKT UNBEKANNT';
  ui.meta.textContent = contactStatus + ' · NAHBEREICHSSCAN ERFORDERLICH';
  ui.inspectButton.hidden = false;
  ui.inspectButton.textContent =
    model.phase === 'approaching' || model.phase === 'inspecting'
      ? 'NAHBEREICHSSCAN LÄUFT'
      : 'NAHBEREICHSSCAN';
  ui.inspectButton.disabled =
    model.phase !== 'idle' ||
    model.salvageEvent !== null ||
    model.salvageEventRecoverySeconds > 0 ||
    !model.scanAvailable;
  ui.inspectButton.title = model.scanAvailable ? '' : 'Kein einsatzfähiges Scansystem';
}

function wreckClaimOwnerLabel(owner: string | undefined): string {
  if (!owner) return '';
  return ' · ANSPRUCH: ' + (owner === 'player' ? 'EIGEN' : 'FREMD');
}

function showSalvageWreck(
  model: SalvageSpaceViewModel,
  ui: SalvageControls,
  wreck: SelectedWreck
): void {
  const kind = ui.card.querySelector<HTMLElement>('.local-selection-kind');
  if (kind) {
    if (!wreck.inspected) kind.textContent = 'KONTAKT';
    else kind.textContent = wreck.containerVariant ? 'CONTAINER' : 'WRACK';
  }
  ui.name.textContent = wreck.inspected ? wreck.name : 'UNBEKANNTER BERGUNGSKONTAKT';
  ui.integrity.style.width = Math.max(0, Math.min(100, wreck.integrity)) + '%';
  if (
    model.sectorEvent?.type === 'distress-rescue' &&
    model.sectorEvent.distressStage === 'approach' &&
    wreck.id === model.wrecks[0]?.id
  ) {
    if (kind) kind.textContent = 'NOTRUF // HAVARIST';
    ui.name.textContent = model.sectorEvent.title;
    ui.meta.textContent = 'TECHNISCHE DIAGNOSE ERFORDERLICH';
    return;
  }
  if (!wreck.inspected) {
    showUninspectedWreck(model, ui, wreck);
    return;
  }
  ui.boardButton.hidden = !wreck.boardable || !model.salvageAvailable;
  const owner = model.wreckClaimOwners[wreck.id];
  ui.claimButton.hidden =
    Boolean(wreck.combatWreckVariant) || !model.salvageAvailable || owner === 'player';
  ui.claimButton.disabled = Boolean(owner) || !wreck.inspected;
  ui.claimButton.textContent = owner ? 'WRACK BEREITS BEANSPRUCHT' : 'WRACK BEANSPRUCHEN · 650 CR';
  ui.meta.textContent =
    wreck.kindLabel +
    ' · QUALITÄT ' +
    wreck.qualityLabel +
    ' · INTEGRITÄT ' +
    wreck.integrity +
    '%' +
    (wreck.componentSignal ? ' · KOMPONENTENSIGNATUR' : '') +
    wreckClaimOwnerLabel(owner) +
    (wreck.boardingCleared
      ? ' · DECKS GESICHERT'
      : wreck.boardable
        ? ' · VERTEIDIGER ' +
          wreck.boardingHostilesRemaining +
          ' · ENTERVERSUCHE ' +
          wreck.boardingAttempts
        : '');
}

function renderSelection(model: SalvageSpaceViewModel, ui: SalvageControls): void {
  const npc = model.npcShips.find((entry) => entry.isSelected);
  const wreck = model.selectedWreck;
  ui.card.hidden = false;
  ui.attackButton.hidden = true;
  ui.inspectButton.hidden = true;
  ui.boardButton.hidden = true;
  ui.claimButton.hidden = true;
  if (npc) {
    showSalvageNpc(model, ui, npc);
  } else if (wreck && isLogisticsDepotId(wreck.id)) {
    showLogisticsDepot(model, ui, wreck);
  } else if (wreck) {
    showSalvageWreck(model, ui, wreck);
    if (model.sectorEvent?.type === 'relics') ui.claimButton.hidden = true;
  } else {
    showSalvageContactHint(model, ui);
  }
}

function createRecoveryTracker(
  options: SalvageSpacePanelOptions,
  panel: SystemLogPanel
): (model: SalvageSpaceViewModel) => void {
  let lastSerial = options.model.recoverySerial;
  let lastComponentSerial = options.model.componentRecoverySerial;
  const inspected = new Set(
    options.model.wrecks.filter((wreck) => wreck.inspected).map((wreck) => wreck.id)
  );

  return (model) => {
    let changed = false;
    for (const wreck of model.wrecks) {
      if (!wreck.inspected || inspected.has(wreck.id)) continue;
      inspected.add(wreck.id);
      options.log.write('BERGUNG > ANALYSE ABGESCHLOSSEN: ' + wreck.name.toUpperCase());
      changed = true;
    }

    if (model.recoverySerial !== lastSerial && model.lastRecovery) {
      lastSerial = model.recoverySerial;
      const resource = model.cargoResources.find(
        (entry) => entry.resourceId === model.lastRecovery?.resourceId
      );
      options.log.write(
        'BERGUNG > +' +
          model.lastRecovery.recovered +
          ' t ' +
          (resource?.name ?? model.lastRecovery.resourceId).toUpperCase()
      );
      if (model.lastRecovery.depleted) options.log.write('BERGUNG > WRACK AUSGESCHLACHTET');
      changed = true;
    }

    if (model.componentRecoverySerial !== lastComponentSerial && model.lastComponentRecovery) {
      lastComponentSerial = model.componentRecoverySerial;
      const result = model.lastComponentRecovery;
      const wreck = model.wrecks.find((entry) => entry.id === result.wreckId);
      const component = wreck?.component;
      if (result.outcome === 'recovered') {
        options.log.write(
          'BERGUNG > KOMPONENTE GEBORGEN: ' + (component?.name ?? result.componentId).toUpperCase()
        );
      } else if (result.outcome === 'destroyed') {
        options.log.write(
          'BERGUNG > KOMPONENTE ZERSTÖRT: ' + (component?.name ?? result.componentId).toUpperCase()
        );
      } else {
        options.log.write('BERGUNG > NICHT GENÜGEND FRACHTRAUM FÜR KOMPONENTE');
      }
      changed = true;
    }

    if (changed) panel.update();
  };
}

function bindSalvagePanelActions(
  ui: SalvageControls,
  renderer: SalvageSpaceRenderer,
  options: SalvageSpacePanelOptions,
  getModel: () => SalvageSpaceViewModel
): () => void {
  const unbindInput = bindSalvageSpaceInput({
    canvas: ui.canvas,
    renderer,
    onSelectWreck: (id) => {
      if (!getModel().combat) options.onSelectWreck(id);
    },
    onSelectNpc: options.onSelectNpc,
    onNavigate: (x, y) => {
      if (!getModel().combat) options.onNavigate({ x, y });
    },
  });
  ui.sectorEventContainer.addEventListener('pointerdown', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLButtonElement>('button[data-distress-action]');
    if (!button || button.disabled || !ui.sectorEventContainer.contains(button)) return;
    const model = getModel();
    if (!model.sectorEvent) return;
    event.preventDefault();
    event.stopPropagation();
    const id = model.sectorEvent.id;
    switch (button.dataset.distressAction) {
      case 'diagnose':
        if (model.selectedWreck?.id !== model.wrecks[0]?.id) break;
        options.onStartDistressDiagnosis(id);
        break;
      case 'repair':
        options.onRepairDistress?.(id);
        break;
      case 'tow':
        options.onTowDistress?.(id);
        break;
      case 'evacuate':
        options.onEvacuateDistress?.(id);
        break;
    }
  });
  ui.longScanButton.addEventListener('click', options.onLongRangeScan);
  bindScanDataToggle(ui.scanLabelsButton, (visible) => renderer.setScanLabelsVisible(visible));
  ui.inspectButton.addEventListener('click', () => {
    const model = getModel();
    const wreck = model.selectedWreck;
    if (wreck && !activateDepotContact(model, options)) options.onInspect(wreck.id);
  });
  ui.claimButton.addEventListener('click', () => {
    const selected = getModel().selectedWreck;
    if (selected?.inspected) options.onClaimWreck(selected.id);
  });
  ui.boardButton.addEventListener('click', () => {
    const model = getModel();
    const wreck = model.selectedWreck;
    if (wreck?.inspected && wreck.boardable && model.salvageAvailable) {
      options.onBoardWreck?.(wreck.id);
    }
  });
  bindAttackSelectedShip(
    ui.attackButton,
    () => getModel().npcShips.find((entry) => entry.isSelected)?.id ?? null,
    options.onAttackNpc
  );
  ui.combatTactics.addEventListener('click', (event) => {
    const grapple = (event.target as HTMLElement).closest('[data-grapple]');
    if (grapple) {
      options.onCombatGrapple();
      return;
    }
    const target = event.target;
    if (!(target instanceof HTMLButtonElement)) return;
    const tactic = target.dataset.tactic as CombatTactic | undefined;
    if (tactic) options.onCombatTactic(tactic);
  });
  ui.cancelButton.addEventListener('click', options.onCancel);
  ui.backButton.addEventListener('click', options.onReturnToStarMap);
  return () => {
    unbindInput();
  };
}

export function createSalvageSpacePanel(options: SalvageSpacePanelOptions): SalvageSpacePanel {
  const shell = createShell(options);
  const display = createEmbeddedCombatDisplay(shell);
  const ui = controls(shell);
  let model = options.model;
  const renderer = new SalvageSpaceRenderer(ui.canvas, model, display.get(), options.audio);
  const workSelector = new SalvageWorkSelector(
    ui.resources,
    ui.workButton,
    options.onStrip,
    options.onRecoverComponent
  );
  display.onChange(() => renderer.update(model, display.get()));
  const systemLog = createSystemLogPanel({
    root: shell,
    log: options.log,
    header: 'BERGUNGSKONTROLLE // SYSTEMLOG',
    placementClass: 'system-log--local',
  });
  const trackRecovery = createRecoveryTracker(options, systemLog);
  const eventPanel = createSalvageEventPanel({
    container: ui.eventContainer,
    log: options.log,
    logPanel: systemLog,
    onChoice: options.onEventChoice,
  });
  const resizeObserver = new ResizeObserver(() => renderer.resize());
  resizeObserver.observe(ui.canvas);

  let lastHudUpdate = -Infinity;
  const update = (next: SalvageSpaceViewModel): void => {
    model = next;
    renderer.update(model);
    display.update(model.combat);
    const now = performance.now();
    if (now - lastHudUpdate < 100) return;
    lastHudUpdate = now;
    const status = statusText(model);
    ui.status.hidden = status.length === 0;
    ui.status.textContent = status;
    updateLongRangeScanButton(
      ui.longScanButton,
      model.scanAvailable,
      model.longRangeScanProgress,
      model.salvageEvent !== null
    );
    ui.cancelButton.hidden = model.phase === 'idle' && !model.depotTransfer;
    const atExit = playerAtLocalExit(
      model.ship.position,
      model.width,
      model.height,
      model.backgroundSeed
    );
    ui.backButton.disabled =
      !atExit ||
      Boolean(model.depotTransfer) ||
      model.phase !== 'idle' ||
      model.salvageEvent !== null ||
      model.salvageEventRecoverySeconds > 0;
    ui.backButton.title = atExit
      ? 'Zur Sternkarte wechseln'
      : 'Zuerst den markierten Ausgang anfliegen';
    ui.canvas.classList.toggle('is-locked', model.salvageEvent !== null);
    eventPanel.update(model.salvageEvent, model.salvageEventRecoverySeconds);
    renderSectorEvent(model, ui.sectorEventContainer);
    renderCargo(model, ui.cargoTotal, ui.cargoList);
    ui.combatTactics.hidden = model.combat === null;
    for (const button of ui.combatTactics.querySelectorAll<HTMLButtonElement>('[data-tactic]')) {
      button.classList.toggle('is-active', button.dataset.tactic === model.combat?.attacker.tactic);
    }
    updateCombatGrappleButton(ui.combatTactics, model.combat);
    renderSelection(model, ui);
    const npcSelected = model.npcShips.some((entry) => entry.isSelected);
    placeAttackTargetButton(
      ui.attackButton,
      ui.card,
      ui.combatTactics,
      model.combat !== null,
      npcSelected
    );
    workSelector.update(model, !npcSelected && !isLogisticsDepotId(model.selectedWreck?.id));
    if (npcSelected && !model.rescue) ui.sectorEventContainer.hidden = true;
    if (model.rescue) ui.attackButton.hidden = true;
    trackRecovery(model);
    if (model.depotTransferMessage) systemLog.update();
  };

  const unbindInput = bindSalvagePanelActions(ui, renderer, options, () => model);
  update(model);

  return {
    update,
    destroy() {
      unbindInput();
      resizeObserver.disconnect();
      renderer.destroy();
      systemLog.destroy();
      shell.remove();
    },
  };
}
