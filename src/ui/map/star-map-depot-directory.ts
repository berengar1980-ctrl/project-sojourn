import type { DepotMapView, StarMapViewModel } from '../../features/star-map/star-map-view-model';

function depotStatus(depot: DepotMapView): string {
  if (depot.playerState === 'waiting') return 'BEWERBUNG LÄUFT';
  if (depot.playerState !== 'licensed') return 'KEINE KONZESSION';
  const base = 'KONZESSION · ' + depot.remaining + '/3 ENTNAHMEN';
  if (depot.outstanding) return base + ' · OFFENE DEPOTFRACHT';
  return base + ' · ' + depot.expiresIn + ' TAGE BIS ABLAUF';
}

export function depotSelectionDescription(model: StarMapViewModel, id: string): string | undefined {
  const depot = model.depots?.find((entry) => entry.id === id);
  if (!depot) return undefined;
  return 'BESTAND ' + depot.stock + ' t · ' + depotStatus(depot);
}

function depotRow(depot: DepotMapView, selected: boolean, select: () => void): HTMLButtonElement {
  const row = document.createElement('button');
  row.type = 'button';
  row.className = 'star-map-directory__item' + (selected ? ' is-selected' : '');
  const title = document.createElement('strong');
  title.textContent = depot.name.toUpperCase() + ' · ' + depot.stock + ' t';
  const slots = document.createElement('small');
  slots.textContent = 'KONZESSIONEN BELEGT ' + depot.occupiedSlots + '/' + depot.slots;
  const status = document.createElement('small');
  status.textContent = depotStatus(depot);
  row.append(title, slots, status);
  for (const resource of depot.resources) {
    const line = document.createElement('small');
    line.textContent = resource.name + ' · ' + resource.quantity + ' t';
    row.append(line);
  }
  row.addEventListener('click', select);
  return row;
}

export function bindDepotDirectory(
  tradePane: HTMLElement,
  getModel: () => StarMapViewModel,
  onSelect: (id: string) => void
): () => void {
  const container = document.createElement('section');
  container.className = 'star-map-menu__pane';
  container.hidden = true;
  tradePane.prepend(container);
  let previous = '';
  return () => {
    const model = getModel();
    const depots = model.depots ?? [];
    const selected = model.navigation.selectedDestinationId;
    const key = JSON.stringify([depots, selected]);
    if (key === previous) return;
    previous = key;
    container.hidden = !depots.length;
    const heading = document.createElement('p');
    heading.className = 'star-map-directory__summary';
    heading.textContent = 'LOGISTIKDEPOTS // LIVE-BESTAND';
    container.replaceChildren(heading);
    for (const depot of depots) {
      container.append(depotRow(depot, depot.id === selected, () => onSelect(depot.id)));
    }
    const hint = document.createElement('p');
    hint.className = 'star-map-menu__hint';
    hint.textContent = 'Bestände können sich während des Anflugs ändern. Keine Warenreservierung.';
    container.append(hint);
  };
}

export function depotRequestAvailable(model: StarMapViewModel, id: string): boolean {
  if (model.playerShip.role !== 'freighter') return false;
  const depots = model.depots ?? [];
  if (!depots.some((depot) => depot.id === id)) return false;
  return !depots.some(
    (depot) =>
      depot.playerState === 'waiting' ||
      (depot.playerState === 'licensed' && (depot.remaining !== 0 || depot.outstanding))
  );
}

export function bindDepotRequestButton(
  card: HTMLElement,
  getModel: () => StarMapViewModel,
  request?: (id: string) => void
): () => void {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'travel-button';
  button.textContent = 'KONZESSION BEANTRAGEN';
  button.hidden = true;
  card.querySelector('.selection-actions')?.append(button);
  button.addEventListener('click', () => {
    const model = getModel();
    const id = model.navigation.selectedDestinationId;
    if (id && depotRequestAvailable(model, id)) request?.(id);
  });
  return () => {
    const model = getModel();
    const id = model.navigation.selectedDestinationId;
    const npcSelected = model.npcShips.some((npc) => npc.isSelected);
    button.hidden = !request || npcSelected || !id || !depotRequestAvailable(model, id);
  };
}
