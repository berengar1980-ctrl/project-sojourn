import { runBoardingEnemyTurn } from './boarding-enemy-turn';
import type { BoardingScene } from './boarding-scene-types';
import type {
  BoardingEncounterSnapshot,
  BoardingHex,
  BoardingUnit,
} from '../../core/boarding-types';
import type { CrewBoardingEncounter } from '../../systems/boarding/crew-boarding-adapter';
import {
  boardingHexDistance,
  boardingHasLineOfSight,
  boardingInExtractionZone,
} from '../../systems/boarding/boarding-geometry';
import { createMenuMusic } from '../../systems/audio/game-audio-service';
import { createBoardingCheckpointStore } from '../../systems/boarding/boarding-checkpoint-service';
import { boardingRosterMarkup, escapeBoardingText } from './boarding-roster-markup';
import {
  type BoardingAction,
  boardingActionButton,
  boardingActionControls,
  boardingActionStatus,
  boardingUnitDetails,
} from './boarding-action-controls';

export interface BoardingTacticalPanel {
  update(): void;
  destroy(): void;
}

interface BoardingTacticalPanelOptions {
  readonly root: HTMLElement;
  readonly encounter: CrewBoardingEncounter;
  readonly onFinish: (snapshot: BoardingEncounterSnapshot) => void;
  readonly missionTitle?: string;
  readonly missionBriefing?: string;
  readonly checkpointEnabled?: boolean;
}

class BoardingTacticalPanelRuntime implements BoardingTacticalPanel {
  private readonly shell: HTMLElement;
  private readonly tactical: CrewBoardingEncounter['tactical'];
  private action: BoardingAction = 'move';
  private checkpointMessage = '';
  private scene: BoardingScene | null = null;
  private destroyed = false;
  private sceneError: string | null = null;
  private readonly music: ReturnType<typeof createMenuMusic>;

  constructor(private readonly options: BoardingTacticalPanelOptions) {
    this.shell = document.createElement('section');
    this.shell.className = 'boarding-shell';
    this.options.root.replaceChildren(this.shell);
    this.tactical = this.options.encounter.tactical;
    this.render();
    this.music = createMenuMusic();
    this.music.setActive(true);
    void this.initializeScene();
  }

  private async initializeScene(): Promise<void> {
    try {
      const { createBoardingScene } = await import('./boarding-scene.js');
      if (this.destroyed) return;
      this.scene = createBoardingScene(
        (hex: BoardingHex, doorId?: string) => this.actOnHex(hex, doorId),
        () => {
          if (!this.destroyed) this.render();
        }
      );
      this.tactical.setPresentationSink((event) => this.scene?.enqueue(event));
    } catch (error) {
      this.sceneError = error instanceof Error ? error.message : String(error);
    }
    if (!this.destroyed) this.render();
  }

  update(): void {
    this.render();
  }

  destroy(): void {
    this.destroyed = true;
    this.music.destroy();
    this.tactical.setPresentationSink(null);
    this.scene?.destroy();
    this.shell.remove();
  }

  private runEnemyTurn(): void {
    runBoardingEnemyTurn(this.tactical);
  }

  private actOnHex(hex: BoardingHex, doorId?: string): void {
    if (!this.scene || this.scene.busy) return;
    const snapshot = this.tactical.getSnapshot();
    if (snapshot.activeTeam !== 'player' || snapshot.outcome !== 'active') return;
    const selected = snapshot.units.find((unit) => unit.id === snapshot.selectedUnitId);
    if (doorId && selected && !snapshot.doorStates[doorId]) {
      this.tactical.openDoor(selected.id, doorId);
      this.render();
      return;
    }
    const target = snapshot.units.find(
      (unit) => unit.q === hex.q && unit.r === hex.r && unit.hp > 0 && !unit.withdrawn
    );
    if (target?.team === 'player') {
      this.tactical.selectUnit(target.id);
      this.action = 'move';
    } else if (selected) {
      const door = snapshot.map.deckWalls
        ? null
        : snapshot.map.doors.find(
            (entry) => entry.q === hex.q && entry.r === hex.r && !snapshot.doorStates[entry.id]
          );
      if (door) this.tactical.openDoor(selected.id, door.id);
      else this.actWithSelected(selected, hex, target);
    }
    this.render();
  }

  private actWithSelected(
    selected: BoardingUnit,
    hex: BoardingHex,
    target: BoardingUnit | undefined
  ): void {
    if (this.action === 'overwatch') {
      if (this.tactical.overwatch(selected.id, hex)) this.action = 'move';
    } else if (this.action === 'suppress') {
      if (this.tactical.suppressArea(selected.id, hex)) this.action = 'move';
    } else if (this.action === 'shoot' && selected.weapon.spreadMode === 'cone') {
      if (this.tactical.fireCone(selected.id, hex) !== null) this.action = 'move';
    } else if (target?.team === 'enemy') this.attackSelected(selected, target);
    else if (this.action === 'move') this.tactical.move(selected.id, hex);
  }

  private attackSelected(selected: BoardingUnit, target: BoardingUnit): void {
    if (boardingHexDistance(selected, target) === 1 && this.action !== 'shoot') {
      this.tactical.melee(selected.id, target.id);
    } else {
      this.tactical.shoot(selected.id, target.id);
    }
  }

  private headerMarkup(
    snapshot: BoardingEncounterSnapshot,
    busy: boolean,
    unavailable: boolean
  ): string {
    const finished = snapshot.outcome !== 'active';
    const selected = snapshot.units.find((unit) => unit.id === snapshot.selectedUnitId);
    const canRetreat =
      snapshot.allowRetreat &&
      (!snapshot.map.extraction ||
        Boolean(selected && boardingInExtractionZone(snapshot.map, selected)));
    const missionTitle = this.options.missionTitle
      ? escapeBoardingText(this.options.missionTitle)
      : escapeBoardingText(snapshot.map.name);
    const checkpointButtons =
      this.options.checkpointEnabled === false
        ? ''
        : `<button type="button" data-boarding-save ${finished || unavailable ? 'disabled' : ''}>KAMPF SPEICHERN</button>
          <button type="button" data-boarding-load ${finished || unavailable ? 'disabled' : ''}>KAMPF LADEN</button>`;
    return `
      <header class="boarding-header">
        <div><span>ENTERKAMPF</span><strong>${missionTitle}</strong><small>${escapeBoardingText(snapshot.map.name)} · RUNDE ${snapshot.round} · ${snapshot.activeTeam === 'player' ? 'EIGENER ZUG' : 'FEINDLICHER ZUG'}</small></div>
        <div class="boarding-actions">
          <button type="button" data-boarding-end ${unavailable || finished || snapshot.activeTeam !== 'player' ? 'disabled' : ''}>ZUG BEENDEN</button>
          <button type="button" data-boarding-retreat ${busy || finished || snapshot.activeTeam !== 'player' || !canRetreat ? 'disabled' : ''}>RÜCKZUG</button>
          ${checkpointButtons}
          ${finished && !busy ? '<button type="button" data-boarding-finish>WEITER</button>' : ''}
        </div>
      </header>
    `;
  }

  private tacticsMarkup(
    snapshot: BoardingEncounterSnapshot,
    selected: BoardingUnit | null,
    unavailable: boolean
  ): string {
    const controls = boardingActionControls(snapshot, selected);
    const button = (action: BoardingAction, name: string, disabled = false): string =>
      boardingActionButton(action, this.action, name, unavailable || !controls.canAct || disabled);
    const { cannotShoot, cannotSuppress, cannotOverwatch, cannotHold } = controls;
    const details = boardingUnitDetails(selected);
    return `
      <div class="boarding-tactics">
        <div class="boarding-tactics-actions">
          ${button('move', 'BEWEGEN')}
          ${button(
            'shoot',
            selected?.weapon.spreadMode === 'cone' ? 'FLAMMENKEGEL · 1 AP' : 'SCHIESSEN · 1 AP',
            cannotShoot
          )}
          ${button('suppress', 'UNTERDRÜCKEN · 1 AP', cannotSuppress)}
          ${button('overwatch', 'FEUERBEREITSCHAFT · 2 AP', cannotOverwatch)}
          <button type="button" data-boarding-hold ${unavailable || cannotHold ? 'disabled' : ''}>DECKUNG HALTEN</button>
        </div>
        <div class="boarding-unit-detail">${escapeBoardingText(details)}</div>
      </div>
    `;
  }

  private emergencyMarkup(snapshot: BoardingEncounterSnapshot, unavailable: boolean): string {
    const emergency = snapshot.emergency;
    if (!emergency) return '';
    const selected = snapshot.units.find((unit) => unit.id === snapshot.selectedUnitId);
    const remaining = Math.max(0, emergency.roundLimit - snapshot.round + 1);
    const items = emergency.loot
      .map((item) => {
        const holder = snapshot.units.find((unit) => unit.id === item.holderId);
        const status = item.secured
          ? 'An Bord'
          : holder
            ? holder.withdrawn
              ? holder.team === 'player'
                ? 'Evakuiert'
                : 'Von Piraten erbeutet'
              : holder.name
            : 'Gelbes Feld';
        const disabled =
          unavailable ||
          snapshot.outcome !== 'active' ||
          snapshot.activeTeam !== 'player' ||
          !selected ||
          item.secured ||
          !!holder ||
          boardingHexDistance(selected, item) > 1 ||
          selected.ap < 1 ||
          item.cargoTons > emergency.cargoFree ||
          !boardingHasLineOfSight(snapshot.map, snapshot.doorStates, selected, item) ||
          emergency.loot.some((loot) => loot.holderId === selected.id);
        return `<div>${escapeBoardingText(item.name)} · ${item.cargoTons} t · ${escapeBoardingText(status)}
        <button data-emergency-loot="${escapeBoardingText(item.id)}" ${disabled ? 'disabled' : ''}>BERGEN · 1 AP</button></div>`;
      })
      .join('');
    const canUnload =
      selected &&
      selected.ap > 0 &&
      boardingInExtractionZone(snapshot.map, selected) &&
      snapshot.emergency.loot.some((item) => item.holderId === selected.id) &&
      snapshot.activeTeam === 'player' &&
      snapshot.outcome === 'active' &&
      !unavailable;
    return `<section class="boarding-briefing"><strong>RUMPFBRUCH IN ${remaining} RUNDEN</strong><p>Freier Frachtraum: ${emergency.cargoFree} t</p><p>Gelbe Felder: Komponenten. Je Person ein Modul; am eigenen Schott abladen oder evakuieren.</p><button data-emergency-unload ${canUnload ? '' : 'disabled'}>MODUL ABLADEN · 1 AP</button>${items}</section>`;
  }

  private sceneMarkup(): string {
    return `
      <div data-boarding-scene class="boarding-scene-slot">
        ${
          this.scene
            ? ''
            : this.sceneError
              ? `<div class="boarding-scene-message" role="alert"><strong>3D-ENTERKAMPF NICHT VERFÜGBAR</strong><span>${escapeBoardingText(this.sceneError)}</span><span>Entwicklungsserver stoppen, npm install ausführen und neu starten. WebGL muss aktiviert sein.</span></div>`
              : '<div class="boarding-scene-message" role="status">3D-ENTERKAMPF WIRD GELADEN …</div>'
        }
      </div>
    `;
  }

  private render(): void {
    const snapshot = this.tactical.getSnapshot();
    const selected = snapshot.units.find((unit) => unit.id === snapshot.selectedUnitId) ?? null;
    const reachable = selected ? this.tactical.reachable(selected.id) : {};
    const busy = this.scene?.busy === true;
    const unavailable = !this.scene || busy;
    const statusLabel = busy
      ? 'KAMPFABLAUF WIRD ABGESPIELT'
      : boardingActionStatus(snapshot, selected, this.action, this.checkpointMessage);
    const log = snapshot.log
      .slice(0, 8)
      .map((entry) => `<div>R${entry.round} · ${entry.text}</div>`)
      .join('');
    const briefing = this.options.missionBriefing
      ? escapeBoardingText(this.options.missionBriefing)
      : '';
    this.shell.innerHTML = `
      ${this.headerMarkup(snapshot, busy, unavailable)}
      <div class="boarding-controls">
        ${this.tacticsMarkup(snapshot, selected, unavailable)}
        ${statusLabel ? `<div class="boarding-status" role="status">${escapeBoardingText(statusLabel)}</div>` : ''}
      </div>
      ${this.sceneMarkup()}
      <aside class="boarding-log">${boardingRosterMarkup(snapshot)}${this.emergencyMarkup(snapshot, unavailable)}${briefing ? `<details class="boarding-briefing"><summary>EINSATZBRIEFING</summary><p>${briefing}</p></details>` : ''}<h3>GEFECHTSPROTOKOLL</h3>${log}</aside>
    `;
    if (this.scene) {
      this.shell.querySelector('[data-boarding-scene]')?.append(this.scene.host);
      this.scene.update(snapshot, reachable);
    }
    this.bindControls();
  }

  private bindEmergencyControls(): void {
    this.shell.querySelector('[data-emergency-unload]')?.addEventListener('click', () => {
      const id = this.tactical.getSnapshot().selectedUnitId;
      if (id) this.tactical.unloadLoot(id);
      this.render();
    });
    for (const button of this.shell.querySelectorAll<HTMLButtonElement>('[data-emergency-loot]')) {
      button.addEventListener('click', () => {
        if (!this.scene || this.scene.busy) return;
        const id = this.tactical.getSnapshot().selectedUnitId;
        if (id && button.dataset.emergencyLoot)
          this.tactical.recoverLoot(id, button.dataset.emergencyLoot);
        this.render();
      });
    }
  }

  private bindControls(): void {
    this.bindEmergencyControls();
    for (const image of this.shell.querySelectorAll<HTMLImageElement>('.boarding-portrait img')) {
      const showFallback = (): void => image.remove();
      image.addEventListener('error', showFallback, { once: true });
      if (image.complete && image.naturalWidth === 0) showFallback();
    }
    for (const button of this.shell.querySelectorAll<HTMLButtonElement>('[data-boarding-unit]')) {
      button.addEventListener('click', () => {
        if (!this.scene || this.scene.busy) return;
        this.tactical.selectUnit(button.dataset.boardingUnit ?? null);
        this.action = 'move';
        this.render();
      });
    }
    this.shell
      .querySelector<HTMLButtonElement>('[data-boarding-save]')
      ?.addEventListener('click', () => {
        try {
          createBoardingCheckpointStore(window.localStorage).save(this.tactical.getSnapshot());
          this.checkpointMessage = 'ENTERKAMPF GESPEICHERT · NUR TAKTISCHER CHECKPOINT';
        } catch {
          this.checkpointMessage = 'SPEICHERN NICHT MÖGLICH · BROWSER-SPEICHER PRÜFEN';
        }
        this.render();
      });
    this.shell
      .querySelector<HTMLButtonElement>('[data-boarding-load]')
      ?.addEventListener('click', () => {
        try {
          const checkpoint = createBoardingCheckpointStore(window.localStorage).load();
          if (checkpoint && this.tactical.restoreCheckpoint(checkpoint)) {
            this.checkpointMessage = 'TAKTISCHER CHECKPOINT GELADEN';
            this.scene?.reset();
            this.scene?.update(this.tactical.getSnapshot(), {});
            this.tactical.setPresentationSink(
              this.scene ? (event) => this.scene?.enqueue(event) : null
            );
            this.runEnemyTurn();
          } else {
            this.checkpointMessage = 'KEIN PASSENDER ENTERKAMPFSTAND VORHANDEN';
          }
        } catch {
          this.checkpointMessage = 'ENTERKAMPFSTAND BESCHÄDIGT ODER NICHT LESBAR';
        }
        this.render();
      });
    for (const action of this.shell.querySelectorAll<HTMLButtonElement>('[data-boarding-action]')) {
      action.addEventListener('click', () => {
        const next = action.dataset.boardingAction;
        if (next === 'move' || next === 'shoot' || next === 'suppress' || next === 'overwatch') {
          this.action = next;
          this.render();
        }
      });
    }
    this.shell
      .querySelector<HTMLButtonElement>('[data-boarding-hold]')
      ?.addEventListener('click', () => {
        const snapshot = this.tactical.getSnapshot();
        if (snapshot.selectedUnitId) this.tactical.holdCover(snapshot.selectedUnitId);
        this.action = 'move';
        this.render();
      });
    this.shell
      .querySelector<HTMLButtonElement>('[data-boarding-end]')
      ?.addEventListener('click', () => {
        this.tactical.endTurn();
        this.runEnemyTurn();
        this.render();
      });
    this.shell
      .querySelector<HTMLButtonElement>('[data-boarding-retreat]')
      ?.addEventListener('click', () => {
        this.tactical.retreat();
        this.render();
      });
    this.shell
      .querySelector<HTMLButtonElement>('[data-boarding-finish]')
      ?.addEventListener('click', () => {
        try {
          if (this.options.checkpointEnabled !== false) {
            createBoardingCheckpointStore(window.localStorage).clear();
          }
        } catch {
          // A disabled browser store must not block finishing the encounter.
        }
        this.music.destroy();
        this.options.onFinish(this.options.encounter.settle());
      });
  }
}

export function createBoardingTacticalPanel(
  options: BoardingTacticalPanelOptions
): BoardingTacticalPanel {
  return new BoardingTacticalPanelRuntime(options);
}
