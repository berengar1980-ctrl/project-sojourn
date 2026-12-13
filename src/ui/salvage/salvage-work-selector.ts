import type { SalvageSpaceViewModel } from '../../features/salvage/salvage-space-view-model';

const RESOURCE_PREFIX = 'resource:';

export function toggleSalvageWorkChoice(
  selected: ReadonlySet<string>,
  choice: string,
  availableResources: readonly string[]
): Set<string> {
  if (choice === 'all') return new Set(availableResources);
  if (choice === 'component') return new Set(selected.has(choice) ? [] : [choice]);
  const next = new Set(selected);
  next.delete('component');
  if (next.has(choice)) next.delete(choice);
  else if (availableResources.includes(choice)) next.add(choice);
  return next;
}

/** Select several materials for one operation; preserve DOM and choices across HUD ticks. */
export class SalvageWorkSelector {
  private model: SalvageSpaceViewModel | null = null;
  private layoutKey: string | null = null;
  private wreckId: string | null = null;
  private choices = new Set<string>();

  constructor(
    private readonly container: HTMLElement,
    private readonly startButton: HTMLButtonElement,
    private readonly onStrip: (wreckId: string, resourceIds: readonly string[]) => void,
    private readonly onComponent: (wreckId: string) => void
  ) {
    container.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const button = target.closest<HTMLButtonElement>('button[data-work-choice]');
      if (!button || button.disabled || !container.contains(button) || !this.model) return;
      const choice = button.dataset.workChoice;
      if (!choice) return;
      this.choices = toggleSalvageWorkChoice(
        this.choices,
        choice,
        this.availableResources(this.model)
      );
      this.refresh();
    });
    startButton.addEventListener('click', () => {
      const wreck = this.model?.selectedWreck;
      if (!wreck || startButton.disabled || this.choices.size === 0) return;
      if (this.choices.has('component')) {
        this.onComponent(wreck.id);
      } else {
        const resourceIds = [...this.choices].map((choice) => choice.slice(RESOURCE_PREFIX.length));
        this.onStrip(wreck.id, resourceIds);
      }
    });
  }

  update(model: SalvageSpaceViewModel, visible = true): void {
    this.model = model;
    const wreck = model.selectedWreck;
    if (!visible || !wreck?.inspected) {
      this.container.hidden = true;
      this.startButton.hidden = true;
      this.layoutKey = null;
      this.wreckId = null;
      this.choices.clear();
      return;
    }
    const choices = [
      ...(wreck.resources.length > 0 ? ['all'] : []),
      ...wreck.resources.map((resource) => RESOURCE_PREFIX + resource.resourceId),
      ...(wreck.component ? ['component'] : []),
    ];
    if (wreck.id !== this.wreckId) {
      this.wreckId = wreck.id;
      this.choices = new Set(this.availableResources(model));
      if (this.choices.size === 0 && this.isAvailable('component', model)) {
        this.choices.add('component');
      }
    }
    const key = wreck.id + ':' + choices.join('|');
    if (key !== this.layoutKey) {
      this.layoutKey = key;
      const heading = document.createElement('div');
      heading.className = 'mining-resource-selector__title';
      heading.textContent = 'BERGUNG // ZIELRESSOURCEN';
      const buttons = document.createElement('div');
      buttons.className = 'mining-resource-selector__choices';
      for (const choice of choices) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.workChoice = choice;
        buttons.append(button);
      }
      const hint = document.createElement('div');
      hint.className = 'mining-resource-selector__hint';
      hint.textContent = 'MATERIALIEN FREI KOMBINIEREN · KOMPONENTEN SEPARAT BERGEN';
      this.container.replaceChildren(heading, buttons, hint);
    }
    this.container.hidden = false;
    this.startButton.hidden = false;
    this.refresh();
  }

  private availableResources(model: SalvageSpaceViewModel): string[] {
    return (model.selectedWreck?.resources ?? [])
      .filter((resource) => resource.remaining > 0)
      .map((resource) => RESOURCE_PREFIX + resource.resourceId);
  }

  private isAvailable(choice: string, model: SalvageSpaceViewModel): boolean {
    const wreck = model.selectedWreck;
    if (!wreck) return false;
    if (choice === 'component') {
      return !wreck.boardable && wreck.component?.status === 'available';
    }
    if (choice === 'all') return this.availableResources(model).length > 0;
    return this.availableResources(model).includes(choice);
  }

  private choiceLabel(
    choice: string,
    wreck: NonNullable<SalvageSpaceViewModel['selectedWreck']>
  ): string {
    if (choice === 'all') return 'ALLE';
    if (choice === 'component' && wreck.component) {
      return (
        'KOMPONENTE · ' +
        wreck.component.name.toUpperCase() +
        ' · ' +
        (wreck.boardable ? 'DECKS UNGESICHERT' : wreck.component.chancePercent + ' %')
      );
    }
    const resource = choice.startsWith(RESOURCE_PREFIX)
      ? wreck.resources.find((entry) => entry.resourceId === choice.slice(RESOURCE_PREFIX.length))
      : null;
    return resource
      ? resource.name.toUpperCase() + ' · ' + Math.round(resource.remaining) + ' t'
      : choice;
  }

  private updateChoiceButtons(
    model: SalvageSpaceViewModel,
    wreck: NonNullable<SalvageSpaceViewModel['selectedWreck']>,
    busy: boolean
  ): void {
    const available = this.availableResources(model);
    for (const button of this.container.querySelectorAll<HTMLButtonElement>('[data-work-choice]')) {
      const choice = button.dataset.workChoice ?? '';
      const active =
        choice === 'all'
          ? available.length > 0 && available.every((id) => this.choices.has(id))
          : this.choices.has(choice);
      button.textContent = this.choiceLabel(choice, wreck);
      button.disabled = busy || !this.isAvailable(choice, model);
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
      button.title =
        choice === 'component' && wreck.boardable ? 'Zuerst die Decks durch Entern sichern.' : '';
    }
  }

  private updateStartButton(model: SalvageSpaceViewModel, busy: boolean): void {
    const tons = this.choices.has('component') ? model.selectedWreck?.component?.cargoTons : 0;
    if (tons && tons > model.cargoCapacityTons - model.cargoUsedTons) {
      this.startButton.textContent = 'ZU WENIG FRACHTRAUM · ' + tons + ' t BENÖTIGT';
      this.startButton.title = 'Vor der Bergung Platz für die Komponente schaffen';
      this.startButton.disabled = true;
      return;
    }
    if (!model.salvageAvailable) {
      this.startButton.textContent = 'BERGUNGSMODUL FEHLT';
      this.startButton.title = 'Dieses Schiff hat kein einsatzfähiges Bergungssystem.';
    } else if (busy) {
      this.startButton.textContent = 'BERGUNGSSYSTEM BESCHÄFTIGT';
      this.startButton.title = '';
    } else {
      const owner = model.selectedWreck
        ? model.wreckClaimOwners[model.selectedWreck.id]
        : undefined;
      this.startButton.textContent =
        owner && owner !== 'player' ? 'UNBEFUGTE BERGUNG STARTEN' : 'BERGUNG STARTEN';
      this.startButton.title = this.choices.size > 0 ? '' : 'Mindestens ein Bergungsziel auswählen';
    }
    this.startButton.disabled = busy || !model.salvageAvailable || this.choices.size === 0;
  }

  private refresh(): void {
    const model = this.model;
    const wreck = model?.selectedWreck;
    if (!model || !wreck || !wreck.inspected) return;
    const busy =
      model.phase !== 'idle' ||
      model.salvageEvent !== null ||
      model.salvageEventRecoverySeconds > 0;
    this.choices = new Set([...this.choices].filter((choice) => this.isAvailable(choice, model)));
    this.updateChoiceButtons(model, wreck, busy);
    this.updateStartButton(model, busy);
  }
}
