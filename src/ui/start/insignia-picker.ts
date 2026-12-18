import {
  DEFAULT_TEAMS,
  DEFAULT_PLAYER_INSIGNIA,
  FACTION_INSIGNIAS,
  INSIGNIA_ASSET,
  INSIGNIA_COLUMNS,
  INSIGNIA_COUNT,
  validateInsignia,
  type ShipInsignia,
} from '../../core/ship-insignia';

function paintSymbol(element: HTMLElement, symbol: number, color: string): void {
  const scale = 100 / (INSIGNIA_COLUMNS - 1);
  element.style.maskImage = 'url(' + INSIGNIA_ASSET + ')';
  element.style.maskSize = '1000% 1000%';
  element.style.maskPosition =
    (symbol % INSIGNIA_COLUMNS) * scale +
    '% ' +
    Math.floor(symbol / INSIGNIA_COLUMNS) * scale +
    '%';
  element.style.backgroundColor = color;
}

function symbolPreview(): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = 'insignia-picker__symbol';
  span.setAttribute('aria-hidden', 'true');
  return span;
}

export function createInsigniaPicker(
  label: string,
  initial: ShipInsignia,
  onChange: () => void = () => {},
  reserved: readonly number[] = []
) {
  let selected = validateInsignia(initial);
  let unavailable = new Set(reserved);
  const element = document.createElement('fieldset');
  element.className = 'insignia-picker';
  const legend = document.createElement('legend');
  legend.textContent = label;
  const colorLabel = document.createElement('label');
  colorLabel.textContent = 'Farbe';
  const input = document.createElement('input');
  input.type = 'color';
  input.value = selected.color;
  colorLabel.append(input);
  const details = document.createElement('details');
  const summary = document.createElement('summary');
  const preview = symbolPreview();
  const caption = document.createElement('span');
  summary.append(preview, caption);
  const grid = document.createElement('div');
  grid.className = 'insignia-picker__grid';
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', label + ' auswählen');
  const buttons = Array.from({ length: INSIGNIA_COUNT }, (_, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.title = 'Symbol ' + (index + 1);
    button.setAttribute('aria-label', button.title);
    const icon = symbolPreview();
    button.append(icon);
    button.addEventListener('click', () => {
      selected = { ...selected, symbol: index };
      sync();
      onChange();
      details.open = false;
      summary.focus();
    });
    grid.append(button);
    return { button, icon };
  });
  function sync(): void {
    paintSymbol(preview, selected.symbol, selected.color);
    caption.textContent = 'Symbol ' + (selected.symbol + 1) + ' auswählen';
    for (const [index, { button, icon }] of buttons.entries()) {
      button.disabled = unavailable.has(index);
      button.setAttribute('aria-pressed', String(index === selected.symbol));
      paintSymbol(icon, index, selected.color);
    }
  }
  input.addEventListener('input', () => {
    selected = validateInsignia({ ...selected, color: input.value });
    sync();
    onChange();
  });
  details.append(summary, grid);
  element.append(legend, colorLabel, details);
  sync();
  return {
    element,
    value: () => ({ ...selected }),
    exclude(symbols: readonly number[]) {
      unavailable = new Set([...reserved, ...symbols]);
      sync();
    },
  };
}

export function createTeamInsigniaPickers(labels: readonly [string, string]) {
  const first = createInsigniaPicker(labels[0], DEFAULT_TEAMS[0], () =>
    second.exclude([first.value().symbol])
  );
  const second = createInsigniaPicker(labels[1], DEFAULT_TEAMS[1], () =>
    first.exclude([second.value().symbol])
  );
  first.exclude([second.value().symbol]);
  second.exclude([first.value().symbol]);
  const element = document.createElement('div');
  element.className = 'insignia-picker__teams';
  element.append(first.element, second.element);
  return { element, values: () => [first.value(), second.value()] as const };
}

/** Keep the established faction emblems exclusive to their banners in campaign modes. */
export function createPersonalInsigniaPicker(label = 'Schiffswappen') {
  return createInsigniaPicker(
    label,
    DEFAULT_PLAYER_INSIGNIA,
    undefined,
    Object.values(FACTION_INSIGNIAS).map((mark) => mark.symbol)
  );
}
