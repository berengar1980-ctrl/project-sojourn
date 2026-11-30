interface FleetPlayerTarget {
  readonly id: string;
  readonly name: string;
}

interface FleetPlayerTargetSelectorOptions {
  readonly getPlayerTargets?: () => readonly FleetPlayerTarget[];
  readonly onSelectTarget?: (targetId: string) => boolean;
}

export function fleetPlayerTargetSelectorMarkup(): string {
  return (
    '<label class="combat-target-select" hidden>ZIEL' +
    '<select data-combat-target aria-label="Hauptangriffsziel"></select></label>'
  );
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character]!;
  });
}

export function renderPlayerTargets(
  targetSelect: HTMLSelectElement,
  targets: readonly FleetPlayerTarget[]
): void {
  const selected = targetSelect.value;
  const optionsHtml = targets
    .map(
      (target) =>
        '<option value="' + escapeHtml(target.id) + '">' + escapeHtml(target.name) + '</option>'
    )
    .join('');
  if (targetSelect.innerHTML !== optionsHtml) targetSelect.innerHTML = optionsHtml;
  targetSelect.disabled = targets.length === 0;
  const control = targetSelect.closest<HTMLElement>('.combat-target-select');
  if (control) control.hidden = targets.length < 2;
  if (targets.some((target) => target.id === selected)) targetSelect.value = selected;
}

export function bindTargetSelector(
  shell: HTMLElement,
  options: FleetPlayerTargetSelectorOptions,
  onChange: () => void
): void {
  const select = shell.querySelector<HTMLSelectElement>('[data-combat-target]');
  const control = select?.closest<HTMLElement>('.combat-target-select');
  if (control) control.hidden = !options.getPlayerTargets || !options.onSelectTarget;
  select?.addEventListener('change', () => {
    if (select.value && options.onSelectTarget?.(select.value)) onChange();
  });
}
