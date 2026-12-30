import { updateLongRangeScanButton } from '../local-operations/local-operations-hud';
import { updateCombatGrappleButton } from '../combat/combat-grapple-controls';
import { placeAttackTargetButton } from '../combat/fleet-attack-target-action';
import { playerAtLocalExit } from '../map/local-space-exit-gate';
import type { LocalSpaceViewModel } from '../../features/local-space/local-space-view-model';

import { type createMiningEventPanel } from './mining-event-panel';

import { type MiningResourceSelector } from './mining-resource-selector';

import {
  type localSpaceControls,
  type createIntegrityTracker,
  type createScanCompletionTracker,
} from './local-space-panel-controls';

function miningStatus(model: LocalSpaceViewModel): string {
  if (model.radioOrder) return model.radioOrder.message;
  if (model.contactInspection?.approaching) return 'ANFLUG FÜR NAHBEREICHSSCAN';
  if (model.contactInspection?.result) return model.contactInspection.result;
  if (model.contactInspection?.departed) return 'KONTROLLZIEL HAT DAS EINSATZGEBIET VERLASSEN';
  if (model.miningEvent) return 'MINING PAUSIERT · ENTSCHEIDUNG ERFORDERLICH';
  if (model.miningRecoverySeconds > 0) {
    return 'MINING-SYSTEME NEUSTART · ' + Math.ceil(model.miningRecoverySeconds) + ' s';
  }
  if (model.longRangeScanProgress != null) {
    return 'FERNBEREICHSSCAN · ' + Math.round(model.longRangeScanProgress * 100) + ' %';
  }
  if (model.shortRangeScanProgress != null) {
    return 'NAHBEREICHSSCAN · ' + Math.round(model.shortRangeScanProgress * 100) + ' %';
  }
  if (model.navigationTarget) return 'NAVIGATION ZUM ZIELPUNKT';
  if (model.scanTarget && model.miningPhase === 'approaching') {
    return 'ANFLUG FÜR NAHBEREICHSSCAN';
  }
  if (model.miningPhase === 'approaching') return 'ANFLUG AUF ABBAUPOSITION';
  if (model.miningPhase === 'extracting') return 'MINING AKTIV';
  return '';
}

function asteroidStatus(model: LocalSpaceViewModel): string {
  const asteroid = model.selectedAsteroid;
  if (!asteroid) return '';
  if (asteroid.registeredOre?.length && asteroid.scanLevel !== 'analyzed') {
    return (
      'KONZESSIONSREGISTER · ' +
      asteroid.registeredOre
        .map((ore) => ore.resourceName + ' ~' + Math.round(ore.amount) + ' t')
        .join(' / ') +
      ' · MENGEN MOEGLICHERWEISE VERALTET'
    );
  }

  if (asteroid.scanLevel === 'unscanned') {
    const identified = asteroid.deposits
      .map((deposit) => deposit.resourceName)
      .filter((name): name is string => name !== null);
    return identified.length > 0
      ? 'NICHT GESCANNT · GEFUNDEN: ' + identified.join(' / ')
      : 'NICHT GESCANNT';
  }

  if (asteroid.scanLevel === 'surveyed') {
    if (asteroid.surveyResult === 'empty') return 'KEINE RESSOURCE ERKANNT';
    return asteroid.deposits.map((deposit) => deposit.resourceName ?? '???').join(' / ');
  }

  if (asteroid.deposits.length === 0) return 'ANALYSE · KEINE RESSOURCE';
  return asteroid.deposits
    .map((deposit) => {
      const name = deposit.resourceName ?? '???';
      return name + ' · GESCHÄTZT ~' + Math.round(deposit.estimatedAmount ?? 0);
    })
    .join(' / ');
}

interface CargoRow {
  readonly resourceId: string;
  readonly name: HTMLElement;
  readonly amount: HTMLElement;
}

const cargoRows = new WeakMap<HTMLElement, readonly CargoRow[]>();

/** Keep the existing DOM when the cargo layout or displayed quantities are unchanged. */
export function renderCargo(
  model: Pick<LocalSpaceViewModel, 'collectedOre' | 'cargoResources'>,
  total: HTMLElement,
  list: HTMLElement
): void {
  const totalText = Math.round(model.collectedOre).toString();
  if (total.textContent !== totalText) total.textContent = totalText;
  let rows = cargoRows.get(list);
  const resources = model.cargoResources;
  if (
    !rows ||
    rows.length !== resources.length ||
    rows.some((row, index) => row.resourceId !== resources[index]!.resourceId)
  ) {
    list.replaceChildren();
    rows = resources.map((resource) => {
      const row = document.createElement('div');
      row.className = 'local-cargo-row';
      const name = document.createElement('span');
      const amount = document.createElement('strong');
      row.append(name, amount);
      list.append(row);
      return { resourceId: resource.resourceId, name, amount };
    });
    if (!rows.length) {
      const empty = document.createElement('div');
      empty.className = 'local-cargo-empty';
      empty.textContent = 'LEER';
      list.append(empty);
    }
    cargoRows.set(list, rows);
  }
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index]!;
    const resource = resources[index]!;
    const name = resource.name.toUpperCase();
    const amount = Math.round(resource.amount).toString();
    if (row.name.textContent !== name) row.name.textContent = name;
    if (row.amount.textContent !== amount) row.amount.textContent = amount;
  }
}

function updateMiningButton(
  button: HTMLButtonElement,
  model: LocalSpaceViewModel,
  miningActive: boolean
): void {
  const selected = model.selectedAsteroid;
  if (!selected) return;

  const knownEmpty = selected.scanLevel !== 'unscanned' && selected.surveyResult === 'empty';
  const targetedRemaining =
    model.miningResourceSelection === null
      ? (selected.totalRemaining ?? 0) > 0
      : selected.deposits.some(
          (deposit) =>
            deposit.resourceId !== null &&
            model.miningResourceSelection?.includes(deposit.resourceId) &&
            (deposit.estimatedAmount ?? 0) > 0
        );
  const depleted = selected.scanLevel === 'analyzed' && !targetedRemaining;
  button.textContent = model.miningAvailable ? 'MINING STARTEN' : 'MINING NICHT VERFÜGBAR';
  button.title = model.miningAvailable
    ? ''
    : 'Dieses Schiff hat kein einsatzfähiges Mining-System.';
  button.disabled =
    !model.miningAvailable || knownEmpty || depleted || (selected.isMiningTarget && miningActive);
}

interface LocalOverlayContext {
  readonly model: LocalSpaceViewModel;
  readonly controls: ReturnType<typeof localSpaceControls>;
  readonly trackIntegrity: ReturnType<typeof createIntegrityTracker>;
  readonly trackScanCompletion: ReturnType<typeof createScanCompletionTracker>;
  readonly miningEventPanel: ReturnType<typeof createMiningEventPanel>;
  readonly miningResourceSelector: MiningResourceSelector;
}

function updateLocalExitButton(
  button: HTMLButtonElement,
  model: LocalSpaceViewModel,
  eventActive: boolean
): void {
  const atExit = playerAtLocalExit(
    model.ship.position,
    model.width,
    model.height,
    model.backgroundSeed
  );
  button.disabled = eventActive || !atExit;
  button.title = atExit ? 'Zur Sternkarte wechseln' : 'Zuerst den markierten Ausgang anfliegen';
}

function showEmptyMiningSelection(
  card: HTMLElement,
  name: HTMLElement,
  meta: HTMLElement,
  oreBar: HTMLElement,
  scanButton: HTMLButtonElement,
  mineButton: HTMLButtonElement
): void {
  const kind = card.querySelector<HTMLElement>('.local-selection-kind');
  if (kind) kind.textContent = 'MINING // ZIELAUSWAHL';
  name.textContent = 'ASTEROID AUSWÄHLEN';
  meta.textContent = '1 · FERNBEREICHSSCAN  2 · KONTAKT WÄHLEN  3 · NAHBEREICHSSCAN';
  oreBar.style.width = '0%';
  scanButton.hidden = true;
  mineButton.hidden = true;
}

function renderContactInspection(context: LocalOverlayContext, selectedId: string): void {
  const { model, controls } = context;
  const { stopButton, warningButton, shortScanButton, attackButton, meta, oreBar } = controls;
  const inspection = model.contactInspection;
  const target = inspection?.targetId === selectedId ? inspection : null;
  const stage = target?.stage;
  stopButton.hidden = stage !== 'approaching';
  stopButton.disabled = stage !== 'approaching';
  stopButton.title = 'Anhaltebefehl · Funkreichweite ' + (target?.stopRange ?? 0) + ' m';
  warningButton.hidden = stage !== 'refused';
  warningButton.disabled = stage !== 'refused';
  shortScanButton.hidden = stage !== 'stopped';
  shortScanButton.disabled = !target || target.active || !model.scanAvailable;
  attackButton.hidden = Boolean(inspection) || model.ship.hardpoints.weaponMounts?.length === 0;
  if (!target) return;
  const labels = {
    approaching: target.stopInRange
      ? 'KONTROLLZIEL · ANHALTEBEFEHL ERTEILEN'
      : 'KONTROLLZIEL · AUTOMATISCHER ANFLUG BEI ANHALTEBEFEHL',
    'stop-approach': 'ABFANGKURS · ANHALTEBEFEHL IN FUNKREICHWEITE',
    refused: 'ANHALTEBEFEHL IGNORIERT · WARNSCHUSS',
    warning: 'WARNSCHUSS · ANFLUG / REAKTION ABWARTEN',
    resisting: 'WARNUNG IGNORIERT · ANGRIFF FREIGEGEBEN',
    stopping: 'ZIEL BREMST AB',
    stopped: target.approaching ? 'ANFLUG FÜR NAHBEREICHSSCAN' : 'ZIEL STEHT · NAHBEREICHSSCAN',
    combat: 'GEFECHT',
    released: 'KONTROLLE ABGESCHLOSSEN',
  };
  if (!model.combat) meta.textContent = target.result ?? labels[target.stage];
  oreBar.style.width = Math.round((model.shortRangeScanProgress ?? 0) * 100) + '%';
}

function renderLocalSelection(
  context: LocalOverlayContext,
  eventActive: boolean,
  miningActive: boolean
): void {
  const { model, controls, miningResourceSelector } = context;
  const { card, name, meta, oreBar, mineButton, shortScanButton, attackButton } = controls;
  const selectedNpc = model.npcShips.find((npc) => npc.isSelected);
  const selected = model.selectedAsteroid;
  controls.stopButton.hidden = true;
  controls.warningButton.hidden = true;
  if (selectedNpc) {
    const kind = card.querySelector<HTMLElement>('.local-selection-kind');
    if (kind) kind.textContent = 'SCHIFF';
    name.textContent = selectedNpc.name;
    meta.textContent =
      model.combat && selectedNpc.id === model.combat.defender.id
        ? 'GEFECHT · SCHILD ' +
          Math.round(model.combat.defender.shieldHp) +
          ' · HÜLLE ' +
          Math.round(model.combat.defender.hullHp)
        : model.combat
          ? 'GEFECHT · NEUES ZIEL MIT ANGREIFEN BESTÄTIGEN'
          : 'SCHIFF · ' + selectedNpc.phase.toUpperCase();
    oreBar.style.width = '100%';
    renderContactInspection(context, selectedNpc.id);
    mineButton.hidden = true;
    miningResourceSelector.update(model, true, false);
    return;
  }
  attackButton.hidden = true;
  shortScanButton.hidden = false;
  mineButton.hidden = false;
  if (!selected) {
    showEmptyMiningSelection(card, name, meta, oreBar, shortScanButton, mineButton);
    miningResourceSelector.update(model, true, false);
    return;
  }
  const kind = card.querySelector<HTMLElement>('.local-selection-kind');
  if (kind) kind.textContent = 'ASTEROID';
  name.textContent =
    selected.scanLevel === 'analyzed' && selected.deposits.length > 0
      ? 'ASTEROID · ' + selected.deposits.length + ' VORKOMMEN'
      : 'ASTEROID';
  meta.textContent =
    asteroidStatus(model) +
    (model.selectedAsteroidClaimOwner
      ? ' · KONZESSION: ' + (model.selectedAsteroidClaimOwner === 'player' ? 'EIGEN' : 'FREMD')
      : '');
  const remaining =
    selected.totalCapacity && selected.totalRemaining != null
      ? (selected.totalRemaining / selected.totalCapacity) * 100
      : 0;
  oreBar.style.width = Math.max(0, remaining) + '%';
  miningResourceSelector.update(model, eventActive);
  shortScanButton.disabled =
    eventActive || !model.scanAvailable || miningActive || selected.scanLevel === 'analyzed';
  updateMiningButton(mineButton, model, miningActive);
}

export function updateLocalOverlay(context: LocalOverlayContext): void {
  const { model, controls, trackIntegrity, trackScanCompletion, miningEventPanel } = context;
  const {
    canvas,
    card,
    claimButton,
    longScanButton,
    cancelButton,
    backButton,
    status,
    cargoTotal,
    cargoList,
    combatTactics,
  } = controls;

  combatTactics.hidden = model.combat === null;
  updateCombatGrappleButton(combatTactics, model.combat);
  for (const button of combatTactics.querySelectorAll<HTMLButtonElement>('[data-tactic]')) {
    button.classList.toggle('is-active', button.dataset.tactic === model.combat?.attacker.tactic);
  }
  const selected = model.selectedAsteroid;
  claimButton.hidden =
    !selected ||
    selected.scanLevel !== 'analyzed' ||
    selected.totalRemaining === 0 ||
    Boolean(model.selectedAsteroidClaimOwner && model.selectedAsteroidClaimOwner !== 'player');
  claimButton.textContent =
    model.selectedAsteroidClaimOwner === 'player'
      ? 'KONZESSION AUFGEBEN'
      : 'KONZESSION REGISTRIEREN · 2.500 CR';
  const miningActive = model.miningPhase !== 'idle';
  const eventActive = model.miningEvent !== null;
  trackScanCompletion(model);
  miningEventPanel.update(model.miningEvent, model.miningRecoverySeconds);
  canvas.classList.toggle('is-locked', eventActive);
  card.hidden = false;
  cancelButton.hidden = !miningActive && !model.contactInspection?.active;
  cancelButton.disabled = eventActive;
  updateLocalExitButton(backButton, model, eventActive);
  renderCargo(model, cargoTotal, cargoList);
  updateLongRangeScanButton(
    longScanButton,
    model.scanAvailable,
    model.longRangeScanProgress,
    eventActive
  );

  trackIntegrity(model);

  const statusText = miningStatus(model);
  status.hidden = statusText.length === 0;
  status.textContent = statusText;

  renderLocalSelection(context, eventActive, miningActive);
  placeAttackTargetButton(
    controls.attackButton,
    controls.card,
    combatTactics,
    model.combat !== null,
    (!model.contactInspection ||
      model.contactInspection.stage === 'resisting' ||
      model.combat !== null) &&
      model.npcShips.some((npc) => npc.isSelected)
  );
}
