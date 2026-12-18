import type { BoardingEncounterSnapshot } from '../core/boarding-types';
import type { SectorSalvageEvent } from '../core/salvage-types';
import { playerCargoFree } from '../core/player-cargo';
import {
  createCrewBoardingEncounter,
  crewBoardingUnits,
} from '../systems/boarding/crew-boarding-adapter';
import { emergencySalvagePlan } from '../systems/salvage/emergency-salvage';
import { getShipDefinition, getShipsByRole, resolveShipRuntimeSetup } from '../systems/ships';
import { createBoardingTacticalPanel } from '../ui/boarding/boarding-tactical-panel';
import { escapeBoardingText } from '../ui/boarding/boarding-roster-markup';
import { controllerShipRuntimeOptions } from './game-controller-runtime-options';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';

function settleLoot(
  context: ControllerRuntimeContext,
  snapshot: BoardingEncounterSnapshot,
  capacity: number
): void {
  const escaped = new Set(
    snapshot.units.filter((u) => u.team === 'player' && u.withdrawn).map((u) => u.id)
  );
  const loot = snapshot.emergency?.loot ?? [];
  for (const item of loot) {
    if (!item.secured && (!item.holderId || !escaped.has(item.holderId))) continue;
    const stored = context.economy.components.store(item.type, item.componentId, item.id, capacity);
    if (stored) context.systemLog.write('NOTBERGUNG > GEBORGEN: ' + stored.name);
  }
  if (!escaped.size) return;
  for (const pirate of snapshot.units.filter(
    (unit) => unit.team === 'enemy' && unit.hp <= 0 && !unit.withdrawn
  )) {
    // Only defeated pirates, not those killed by the final collapse.
    if (snapshot.emergency?.collapseVictims.includes(pirate.id)) continue;
    context.crew.grantBoardingEquipment(pirate.weapon.id);
    context.crew.grantBoardingEquipment(pirate.meleeWeapon.id);
    context.crew.grantBoardingEquipment('flak_armour');
  }
}

export function mountEmergencySalvage(
  context: ControllerRuntimeContext,
  event: SectorSalvageEvent,
  returnToMap: () => void
): void {
  const { state, root, economy } = context;
  const capacity = resolveShipRuntimeSetup(
    state.activeShip,
    controllerShipRuntimeOptions(context)
  ).cargoCapacityTons;
  const plan = emergencySalvagePlan(event, playerCargoFree(economy.trade.player, capacity));
  const available = crewBoardingUnits(context.crew);
  state.mode = 'boarding';
  state.shipSwitcher?.destroy();
  state.shipSwitcher = null;
  context.audio.clearPlayerRcs();
  const role =
    event.wreckKind === 'salvager'
      ? 'salvage'
      : event.wreckKind === 'miner'
        ? 'mining'
        : event.wreckKind;
  const wreck = getShipsByRole(role)[0];
  const pirate = plan.enemyUnits.length ? getShipDefinition('pirate-raider-60m') : null;
  const contact = wreck
    ? `<div class="emergency-contacts"><img class="emergency-wreck" alt="Instabiles Wrack" src="${escapeBoardingText(wreck.sprite.assetUrl)}">${pirate ? `<img class="emergency-pirate" alt="Angedocktes Piratenschiff" src="${escapeBoardingText(pirate.sprite.assetUrl)}">` : ''}</div>`
    : '';
  root.innerHTML = `<section class="boarding-shell emergency-briefing"><div class="boarding-controls">
    <h2>NOTBERGUNG · INSTABILES WRACK</h2>
    ${contact}<p>Rumpfbruch in ${plan.mission.roundLimit} taktischen Runden.</p>
    <p>${plan.enemyUnits.length ? 'Piratenschiff angedockt · fremdes Enterteam an Bord' : 'Kein angedocktes Piratenschiff erkannt'}</p>
    <p>Enterteam auswählen (maximal drei) · Freier Frachtraum: ${plan.mission.cargoFree} t</p>
    <div data-emergency-crew>${available
      .map(
        (unit, index) =>
          `<label class="boarding-roster-card"><input type="checkbox" value="${escapeBoardingText(unit.id)}" ${index < 3 ? 'checked' : ''}> ${escapeBoardingText(unit.name)} · LP ${unit.hp ?? 10} · ${escapeBoardingText(unit.weapon?.name ?? '')}</label>`
      )
      .join('')}</div>
    <button data-emergency-start>ENTERN</button> <button data-emergency-cancel>ABBRECHEN</button>
    </div></section>`;
  const inputs = [...root.querySelectorAll<HTMLInputElement>('[data-emergency-crew] input')];
  const start = root.querySelector<HTMLButtonElement>('[data-emergency-start]')!;
  const selectedIds = () => inputs.filter((entry) => entry.checked).map((entry) => entry.value);
  const refresh = () => {
    const count = selectedIds().length;
    start.disabled = count < 1 || count > 3;
    for (const input of inputs) input.disabled = count >= 3 && !input.checked;
  };
  for (const input of inputs) input.addEventListener('change', refresh);
  refresh();
  root.querySelector('[data-emergency-cancel]')?.addEventListener('click', returnToMap);
  start.addEventListener('click', () => {
    const ids = selectedIds();
    if (ids.length < 1 || ids.length > 3 || !economy.salvageEvents.acceptForPlayer(event.id))
      return;
    const encounter = createCrewBoardingEncounter({
      roster: context.crew,
      seed: event.fieldSeed,
      mapId: plan.mapId,
      enemyUnits: plan.enemyUnits,
      emergency: plan.mission,
      selectedCrewIds: ids,
    });
    state.boardingPanel = createBoardingTacticalPanel({
      root,
      encounter,
      checkpointEnabled: false,
      missionTitle: 'Notbergung',
      missionBriefing:
        'Gelbe Felder bergen. Je Person ein Modul; am Schott abladen. Rückzug am eigenen Schott vor dem Rumpfbruch.',
      onFinish(snapshot) {
        if (economy.salvageEvents.resolve(event.id)) settleLoot(context, snapshot, capacity);
        context.systemLog.write('NOTBERGUNG > EINSATZ BEENDET');
        returnToMap();
      },
    });
  });
}
